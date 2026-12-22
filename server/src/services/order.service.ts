import { randomBytes } from 'node:crypto';

import { Types } from 'mongoose';
import type { z } from 'zod';

import { badRequest, conflict, forbidden, notFound } from '../lib/http-error.js';
import { withTransaction, type OptionalSession } from '../lib/transaction.js';
import { ListingModel } from '../models/listing.model.js';
import { OrderModel, type OrderDocument, type OrderItem } from '../models/order.model.js';
import { PaymentModel } from '../models/payment.model.js';
import { UserModel } from '../models/user.model.js';
import type { OrderStatus, PaymentStatus, Role } from '../types/domain.js';
import {
  type adminOrderQuerySchema,
  type createOrderSchema,
  type orderQuerySchema,
} from '../validation/order.schemas.js';
import { recordAudit } from './audit.service.js';
import { paginationMeta } from './listing.service.js';
import { createNotification } from './notification.service.js';

type CreateOrderInput = z.infer<typeof createOrderSchema>;
type OrderQuery = z.infer<typeof orderQuerySchema>;
type AdminOrderQuery = z.infer<typeof adminOrderQuerySchema>;

/** Server-controlled delivery fee in BDT paisa: 60 BDT in Dhaka, 120 BDT elsewhere. */
const calculateDeliveryFee = (division?: string): number => {
  if (division && division.trim().toLowerCase() === 'dhaka') {
    return 6000;
  }
  return 12000;
};

const generateOrderNumber = (): string => {
  const datePart = new Date().toISOString().slice(0, 10).replaceAll('-', '');
  const rand = randomBytes(3).toString('hex').toUpperCase();
  return `BD-${datePart}-${rand}`;
};

const SELLER_TRANSITIONS: Partial<Record<OrderStatus, OrderStatus[]>> = {
  PENDING: ['REJECTED'],
  CONFIRMED: ['PROCESSING', 'SHIPPED'],
  PROCESSING: ['SHIPPED'],
  SHIPPED: ['DELIVERED'],
};

const BUYER_TRANSITIONS: Partial<Record<OrderStatus, OrderStatus[]>> = {
  PENDING: ['CANCELLED'],
  SHIPPED: ['DELIVERED'],
};

const ADMIN_TRANSITIONS: Partial<Record<OrderStatus, OrderStatus[]>> = {
  PENDING: ['CONFIRMED', 'CANCELLED', 'REJECTED'],
  CONFIRMED: ['PROCESSING', 'SHIPPED', 'CANCELLED'],
  PROCESSING: ['SHIPPED', 'CANCELLED'],
  SHIPPED: ['DELIVERED', 'CANCELLED'],
};

const STOCK_RESTORE_STATUSES = new Set<OrderStatus>(['CANCELLED', 'REJECTED']);

interface OrderViewDoc extends Omit<OrderDocument, 'buyer' | 'seller'> {
  _id: unknown;
  buyer: unknown;
  seller: unknown;
}

const refUserView = (value: unknown): { id: string; name?: string; email?: string; businessName?: string } | string => {
  if (value && typeof value === 'object' && '_id' in value) {
    const ref = value as { _id: unknown; name?: string; email?: string; businessName?: string };
    return {
      id: String(ref._id),
      ...(ref.name ? { name: ref.name } : {}),
      ...(ref.email ? { email: ref.email } : {}),
      ...(ref.businessName ? { businessName: ref.businessName } : {}),
    };
  }
  return String(value);
};

export const toOrderView = (doc: OrderViewDoc) => ({
  id: String(doc._id),
  orderNumber: doc.orderNumber,
  buyer: refUserView(doc.buyer),
  seller: refUserView(doc.seller),
  items: doc.items.map((item) => ({
    listingId: String(item.listing),
    title: item.title,
    ...(item.slug ? { slug: item.slug } : {}),
    ...(item.image ? { image: item.image } : {}),
    ...(item.seller ? { sellerId: String(item.seller) } : {}),
    unitPrice: item.unitPrice,
    quantity: item.quantity,
    lineTotal: item.lineTotal,
  })),
  subtotal: doc.subtotal,
  deliveryFee: doc.deliveryFee,
  totalAmount: doc.totalAmount,
  deliveryAddress: doc.deliveryAddress,
  ...(doc.buyerMessage ? { buyerMessage: doc.buyerMessage } : {}),
  status: doc.status,
  paymentStatus: doc.paymentStatus ?? 'PENDING',
  statusHistory: (doc.statusHistory ?? []).map((entry) => ({
    status: entry.status,
    at: entry.at,
    ...(entry.note ? { note: entry.note } : {}),
    ...(entry.changedBy ? { changedBy: String(entry.changedBy) } : {}),
  })),
  currency: doc.currency,
  createdAt: doc.createdAt,
  updatedAt: doc.updatedAt,
});

const reserveStock = async (
  listingId: Types.ObjectId,
  quantity: number,
  session: OptionalSession,
) => {
  const updated = await ListingModel.findOneAndUpdate(
    {
      _id: listingId,
      status: 'APPROVED',
      isAvailable: true,
      stockQuantity: { $gte: quantity },
    },
    { $inc: { stockQuantity: -quantity } },
    { returnDocument: 'after', session },
  )
    .lean()
    .exec();

  if (updated) {
    if ((updated.stockQuantity ?? 0) === 0) {
      await ListingModel.updateOne(
        { _id: listingId, stockQuantity: 0 },
        { $set: { isAvailable: false } },
        { session },
      ).exec();
    }
    return updated;
  }

  // Legacy listing fallback: treat missing stockQuantity as 1 unit.
  if (quantity === 1) {
    const legacy = await ListingModel.findOneAndUpdate(
      {
        _id: listingId,
        status: 'APPROVED',
        isAvailable: true,
        stockQuantity: { $exists: false },
      },
      { $set: { stockQuantity: 0, isAvailable: false } },
      { returnDocument: 'after', session },
    )
      .lean()
      .exec();
    if (legacy) return legacy;
  }

  return null;
};

const restoreStock = async (items: OrderItem[], session: OptionalSession): Promise<void> => {
  for (const item of items) {
    await ListingModel.updateOne(
      { _id: item.listing },
      {
        $inc: { stockQuantity: item.quantity },
        $set: { isAvailable: true },
      },
      { session },
    ).exec();
  }
};

export const createOrder = async (buyerId: string, input: CreateOrderInput) => {
  // Collapse duplicate listingIds so quantity checks are atomic and accurate.
  const quantityByListing = new Map<string, number>();
  for (const entry of input.items) {
    quantityByListing.set(
      entry.listingId,
      (quantityByListing.get(entry.listingId) ?? 0) + entry.quantity,
    );
  }

  return withTransaction(async (session) => {
    const listingIds = [...quantityByListing.keys()].map((id) => new Types.ObjectId(id));
    const listings = await ListingModel.find({ _id: { $in: listingIds } }, null, { session })
      .lean()
      .exec();

    if (listings.length !== listingIds.length) {
      throw notFound('One or more listings were not found', 'LISTING_NOT_FOUND');
    }

    const sellerIds = new Set(listings.map((listing) => String(listing.seller)));
    if (sellerIds.size !== 1) {
      throw badRequest(
        'All items in a single order must belong to the same seller',
        'MULTIPLE_SELLERS',
      );
    }

    const sellerId = [...sellerIds][0];
    if (sellerId === buyerId) {
      throw forbidden('You cannot purchase your own listing', 'SELF_PURCHASE');
    }

    for (const listing of listings) {
      if (listing.status !== 'APPROVED' || !listing.isAvailable) {
        throw conflict(`Listing "${listing.title}" is not available for purchase`, 'LISTING_UNAVAILABLE');
      }
      const requested = quantityByListing.get(String(listing._id)) ?? 1;
      const available = listing.stockQuantity ?? 1;
      if (requested > available) {
        throw conflict(`Insufficient stock for "${listing.title}"`, 'INSUFFICIENT_STOCK');
      }
    }

    const reserved: OrderItem[] = [];
    try {
      for (const listing of listings) {
        const quantity = quantityByListing.get(String(listing._id)) ?? 1;
        const locked = await reserveStock(new Types.ObjectId(String(listing._id)), quantity, session);
        if (!locked) {
          throw conflict(`Insufficient stock for "${listing.title}"`, 'INSUFFICIENT_STOCK');
        }

        const primaryImage = [...(locked.images ?? [])].sort((a, b) => a.sortOrder - b.sortOrder)[0];
        reserved.push({
          listing: new Types.ObjectId(String(locked._id)),
          title: locked.title,
          slug: locked.slug,
          ...(primaryImage?.url ? { image: primaryImage.url } : {}),
          seller: new Types.ObjectId(sellerId),
          unitPrice: locked.price,
          quantity,
          lineTotal: locked.price * quantity,
        });
      }

      const subtotal = reserved.reduce((sum, item) => sum + item.lineTotal, 0);
      const deliveryFee = calculateDeliveryFee(input.deliveryAddress.division);
      const totalAmount = subtotal + deliveryFee;

      const [created] = await OrderModel.create(
        [
          {
            orderNumber: generateOrderNumber(),
            buyer: new Types.ObjectId(buyerId),
            seller: new Types.ObjectId(sellerId),
            items: reserved,
            subtotal,
            deliveryFee,
            totalAmount,
            deliveryAddress: input.deliveryAddress,
            ...(input.buyerMessage ? { buyerMessage: input.buyerMessage } : {}),
            status: 'PENDING',
            paymentStatus: 'PENDING',
            statusHistory: [
              {
                status: 'PENDING',
                at: new Date(),
                note: 'Order placed',
                changedBy: new Types.ObjectId(buyerId),
              },
            ],
          },
        ],
        { session },
      );

      await createNotification(
        {
          recipientId: sellerId,
          type: 'ORDER_PLACED',
          title: 'New Order Received',
          message: `Order ${created.orderNumber} was placed for ${reserved[0].title}${reserved.length > 1 ? ` (+${reserved.length - 1} more)` : ''}.`,
          link: `/dashboard/seller/sales`,
        },
        session,
      );

      const populated = await OrderModel.findById(created._id, null, { session })
        .populate('buyer', 'name email')
        .populate('seller', 'name businessName')
        .lean()
        .exec();

      return toOrderView(populated as unknown as OrderViewDoc);
    } catch (error) {
      // Standalone MongoDB fallback: undo partial stock decrements if a later step fails.
      if (!session && reserved.length > 0) {
        await restoreStock(reserved, undefined);
      }
      throw error;
    }
  });
};

const listOrdersForFilter = async (
  filter: Record<string, unknown>,
  query: OrderQuery,
  includeBuyerEmail: boolean,
) => {
  const [docs, total] = await Promise.all([
    OrderModel.find(filter)
      .populate('buyer', includeBuyerEmail ? 'name email' : 'name')
      .populate('seller', 'name businessName')
      .sort({ createdAt: -1, _id: -1 })
      .skip((query.page - 1) * query.limit)
      .limit(query.limit)
      .lean()
      .exec(),
    OrderModel.countDocuments(filter).exec(),
  ]);

  return {
    items: docs.map((doc) => toOrderView(doc as unknown as OrderViewDoc)),
    pagination: paginationMeta(query.page, query.limit, total),
  };
};

export const listMyOrders = async (buyerId: string, query: OrderQuery) => {
  const filter: Record<string, unknown> = { buyer: new Types.ObjectId(buyerId) };
  if (query.status) filter.status = query.status;
  if (query.paymentStatus) filter.paymentStatus = query.paymentStatus;
  return listOrdersForFilter(filter, query, false);
};

export const listSellerOrders = async (sellerId: string, query: OrderQuery) => {
  const filter: Record<string, unknown> = { seller: new Types.ObjectId(sellerId) };
  if (query.status) filter.status = query.status;
  if (query.paymentStatus) filter.paymentStatus = query.paymentStatus;
  return listOrdersForFilter(filter, query, true);
};

export const listAdminOrders = async (query: AdminOrderQuery) => {
  const filter: Record<string, unknown> = {};
  if (query.status) filter.status = query.status;
  if (query.paymentStatus) filter.paymentStatus = query.paymentStatus;
  if (query.from || query.to) {
    const createdAt: Record<string, Date> = {};
    if (query.from) createdAt.$gte = new Date(query.from);
    if (query.to) createdAt.$lte = new Date(query.to);
    filter.createdAt = createdAt;
  }
  if (query.search) {
    const escaped = query.search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const pattern = new RegExp(escaped, 'i');
    const matchedUsers = await UserModel.find({
      $or: [{ name: pattern }, { email: pattern }],
    })
      .select('_id')
      .limit(50)
      .lean()
      .exec();
    const userIds = matchedUsers.map((u) => u._id);

    const orClauses: Record<string, unknown>[] = [{ orderNumber: pattern }];
    if (/^[0-9a-fA-F]{24}$/.test(query.search)) {
      orClauses.push({ _id: new Types.ObjectId(query.search) });
    }
    if (userIds.length > 0) {
      orClauses.push({ buyer: { $in: userIds } }, { seller: { $in: userIds } });
    }
    filter.$or = orClauses;
  }

  return listOrdersForFilter(filter, query, true);
};

export const getOrderById = async (orderId: string, actorId: string, actorRole: Role) => {
  const doc = await OrderModel.findById(orderId)
    .populate('buyer', 'name email')
    .populate('seller', 'name businessName')
    .lean()
    .exec();

  if (!doc) throw notFound('Order not found');

  const buyerId = String((doc.buyer as { _id?: unknown })?._id ?? doc.buyer);
  const sellerId = String((doc.seller as { _id?: unknown })?._id ?? doc.seller);

  if (actorRole !== 'ADMIN' && actorId !== buyerId && actorId !== sellerId) {
    throw forbidden('You do not have access to this order', 'ORDER_ACCESS_DENIED');
  }

  return toOrderView(doc as unknown as OrderViewDoc);
};

const notifyOrderStatus = async (
  recipientId: string,
  orderNumber: string,
  orderId: string,
  status: OrderStatus,
  recipientRole: 'buyer' | 'seller',
  note: string | undefined,
  session: OptionalSession,
) => {
  const link =
    recipientRole === 'buyer'
      ? `/dashboard/user/orders/${orderId}`
      : `/dashboard/seller/sales`;
  await createNotification(
    {
      recipientId,
      type: 'ORDER_STATUS_UPDATED',
      title: `Order ${orderNumber} — ${status}`,
      message: note
        ? `Order ${orderNumber} is now ${status}. Note: ${note}`
        : `Order ${orderNumber} status updated to ${status}.`,
      link,
    },
    session,
  );
};

export const transitionOrderStatus = async (
  orderId: string,
  actorId: string,
  actorRole: Role,
  nextStatus: OrderStatus,
  note?: string,
) =>
  withTransaction(async (session) => {
    const order = await OrderModel.findById(orderId, null, { session }).lean().exec();
    if (!order) throw notFound('Order not found');

    const buyerId = String(order.buyer);
    const sellerId = String(order.seller);
    const isBuyer = buyerId === actorId;
    const isSeller = sellerId === actorId;
    const isAdmin = actorRole === 'ADMIN';

    if (!isBuyer && !isSeller && !isAdmin) {
      throw forbidden('You do not have access to this order', 'ORDER_ACCESS_DENIED');
    }

    const allowed = isAdmin
      ? ADMIN_TRANSITIONS[order.status] ?? []
      : isSeller
        ? SELLER_TRANSITIONS[order.status] ?? []
        : BUYER_TRANSITIONS[order.status] ?? [];

    if (!allowed.includes(nextStatus)) {
      throw conflict(
        `Cannot transition order from ${order.status} to ${nextStatus}`,
        'INVALID_ORDER_TRANSITION',
      );
    }

    // Paid orders cannot be unilaterally cancelled by a buyer; admin handles refunds.
    if (!isAdmin && nextStatus === 'CANCELLED' && order.paymentStatus === 'PAID') {
      throw conflict(
        'Paid orders cannot be cancelled directly; please contact support for a refund',
        'ORDER_ALREADY_PAID',
      );
    }

    const updated = await OrderModel.findOneAndUpdate(
      { _id: orderId, status: order.status },
      {
        $set: { status: nextStatus },
        $push: {
          statusHistory: {
            status: nextStatus,
            at: new Date(),
            ...(note ? { note } : {}),
            changedBy: new Types.ObjectId(actorId),
          },
        },
      },
      { returnDocument: 'after', session },
    )
      .populate('buyer', 'name email')
      .populate('seller', 'name businessName')
      .lean()
      .exec();

    if (!updated) {
      throw conflict('Order status changed concurrently; please retry', 'CONCURRENT_UPDATE');
    }

    if (STOCK_RESTORE_STATUSES.has(nextStatus)) {
      await restoreStock(order.items, session);
    }

    if (isAdmin) {
      await recordAudit(
        {
          actorId,
          action: `ORDER_STATUS_${nextStatus}`,
          targetType: 'order',
          targetId: orderId,
          note,
        },
        session,
      );
    }

    if (!isBuyer) {
      await notifyOrderStatus(buyerId, order.orderNumber, orderId, nextStatus, 'buyer', note, session);
    }
    if (!isSeller) {
      await notifyOrderStatus(sellerId, order.orderNumber, orderId, nextStatus, 'seller', note, session);
    }

    return toOrderView(updated as unknown as OrderViewDoc);
  });

export const refundAdminOrder = async (orderId: string, adminId: string, note?: string) =>
  withTransaction(async (session) => {
    const order = await OrderModel.findById(orderId, null, { session }).lean().exec();
    if (!order) throw notFound('Order not found');
    if (order.paymentStatus !== 'PAID') {
      throw conflict('Only paid orders can be refunded', 'ORDER_NOT_PAID');
    }

    await PaymentModel.updateMany(
      { order: order._id, status: 'PAID' },
      { $set: { status: 'REFUNDED' } },
      { session },
    ).exec();

    const updated = await OrderModel.findByIdAndUpdate(
      orderId,
      {
        $set: { status: 'CANCELLED', paymentStatus: 'REFUNDED' satisfies PaymentStatus },
        $push: {
          statusHistory: {
            status: 'CANCELLED',
            at: new Date(),
            note: note ? `Refunded: ${note}` : 'Order refunded by admin',
            changedBy: new Types.ObjectId(adminId),
          },
        },
      },
      { returnDocument: 'after', session },
    )
      .populate('buyer', 'name email')
      .populate('seller', 'name businessName')
      .lean()
      .exec();

    await restoreStock(order.items, session);

    await recordAudit(
      {
        actorId: adminId,
        action: 'ORDER_REFUNDED',
        targetType: 'order',
        targetId: orderId,
        note,
      },
      session,
    );

    await createNotification(
      {
        recipientId: String(order.buyer),
        type: 'PAYMENT_REFUNDED',
        title: `Refund Processed — ${order.orderNumber}`,
        message: note
          ? `Your payment for order ${order.orderNumber} was refunded: ${note}`
          : `Your payment for order ${order.orderNumber} has been refunded.`,
        link: `/dashboard/user/orders/${orderId}`,
      },
      session,
    );

    return toOrderView(updated as unknown as OrderViewDoc);
  });
