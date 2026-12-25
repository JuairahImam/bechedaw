import { conflict, forbidden } from '../lib/http-error.js';
import { paginationMeta } from '../lib/pagination.js';
import { withTransaction } from '../lib/transaction.js';
import { ListingModel } from '../models/listing.model.js';
import { OrderModel } from '../models/order.model.js';
import { SellerApplicationModel } from '../models/seller-application.model.js';
import { UserModel, type UserDocument } from '../models/user.model.js';
import type { SafeUser, SellerStatus } from '../types/domain.js';
import { recordAudit } from './audit.service.js';
import { createNotification } from './notification.service.js';
import { getUserById, listUsers, updateUser, type UserListFilter } from './user.service.js';

export const listManagedUsers = async (filter: UserListFilter = {}) => listUsers(filter);

export interface AdminSellerQuery {
  search?: string;
  status?: SellerStatus;
  page: number;
  limit: number;
}

export const listManagedSellers = async (query: AdminSellerQuery) => {
  const filter: Record<string, unknown> = {};

  if (query.status) {
    filter.sellerStatus = query.status;
  } else {
    filter.$or = [{ role: 'SELLER' }, { sellerStatus: { $ne: 'NOT_APPLIED' } }];
  }

  if (query.search) {
    const escaped = query.search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const pattern = new RegExp(escaped, 'i');
    const searchOr = [
      { name: pattern },
      { email: pattern },
      { businessName: pattern },
    ];
    if (Array.isArray(filter.$or)) {
      filter.$and = [{ $or: filter.$or }, { $or: searchOr }];
      delete filter.$or;
    } else {
      filter.$or = searchOr;
    }
  }

  const [docs, total] = await Promise.all([
    UserModel.find(filter)
      .sort({ createdAt: -1, _id: -1 })
      .skip((query.page - 1) * query.limit)
      .limit(query.limit)
      .lean()
      .exec(),
    UserModel.countDocuments(filter).exec(),
  ]);

  return {
    sellers: docs.map((raw) => {
      const doc = raw as Partial<UserDocument> & {
        _id: unknown;
        email?: string;
        name?: string;
        createdAt?: Date;
        updatedAt?: Date;
      };
      return {
        id: String(doc._id),
        email: doc.email ?? '',
        name: doc.name ?? null,
        role: doc.role ?? 'USER',
        sellerStatus: doc.sellerStatus ?? 'NOT_APPLIED',
        isBanned: doc.isBanned ?? false,
        isVerified: doc.isVerified ?? false,
        businessName: doc.businessName ?? null,
        createdAt: doc.createdAt,
        updatedAt: doc.updatedAt,
      };
    }),
    pagination: paginationMeta(query.page, query.limit, total),
  };
};

export const getManagedUser = async (userId: string): Promise<SafeUser> => getUserById(userId);

export const getManagedUserOrders = async (userId: string) => {
  await getUserById(userId);
  const docs = await OrderModel.find({ buyer: userId })
    .populate('seller', 'name businessName')
    .sort({ createdAt: -1 })
    .limit(50)
    .lean()
    .exec();
  return docs.map((o) => ({
    id: String(o._id),
    orderNumber: o.orderNumber,
    seller: o.seller,
    totalAmount: o.totalAmount,
    status: o.status,
    paymentStatus: o.paymentStatus ?? 'PENDING',
    createdAt: o.createdAt,
  }));
};

export const getSellerOverviewForAdmin = async (sellerId: string) => {
  const seller = await getUserById(sellerId);
  const [listings, sales] = await Promise.all([
    ListingModel.find({ seller: sellerId })
      .populate('category', 'name slug')
      .sort({ createdAt: -1 })
      .limit(50)
      .lean()
      .exec(),
    OrderModel.find({ seller: sellerId })
      .populate('buyer', 'name email')
      .sort({ createdAt: -1 })
      .limit(50)
      .lean()
      .exec(),
  ]);

  return {
    seller,
    listings: listings.map((l) => ({
      id: String(l._id),
      title: l.title,
      slug: l.slug,
      price: l.price,
      status: l.status,
      isAvailable: l.isAvailable,
      isFeatured: l.isFeatured ?? false,
      viewCount: l.viewCount,
      category: l.category,
      createdAt: l.createdAt,
    })),
    sales: sales.map((o) => ({
      id: String(o._id),
      orderNumber: o.orderNumber,
      buyer: o.buyer,
      totalAmount: o.totalAmount,
      status: o.status,
      paymentStatus: o.paymentStatus ?? 'PENDING',
      createdAt: o.createdAt,
    })),
  };
};

export const banUser = async (
  userId: string,
  adminId: string,
  reason?: string,
): Promise<SafeUser> =>
  withTransaction(async (session) => {
    if (userId === adminId) throw forbidden('Cannot ban yourself', 'SELF_BAN');

    const user = await getUserById(userId, session);
    if (user.isBanned) throw conflict('User is already banned', 'ALREADY_BANNED');

    const updated = await updateUser(userId, { isBanned: true }, session);
    await recordAudit(
      { actorId: adminId, action: 'USER_BANNED', targetType: 'user', targetId: userId, note: reason },
      session,
    );
    return updated;
  });

export const unbanUser = async (userId: string, adminId: string): Promise<SafeUser> =>
  withTransaction(async (session) => {
    const user = await getUserById(userId, session);
    if (!user.isBanned) throw conflict('User is not banned', 'NOT_BANNED');

    const updated = await updateUser(userId, { isBanned: false }, session);
    await recordAudit(
      { actorId: adminId, action: 'USER_UNBANNED', targetType: 'user', targetId: userId },
      session,
    );
    return updated;
  });

/** Grants SELLER directly; ADMIN can never be assigned through an endpoint. */
export const promoteToSeller = async (userId: string, adminId: string): Promise<SafeUser> =>
  withTransaction(async (session) => {
    const user = await getUserById(userId, session);
    if (user.isBanned) throw forbidden('Cannot promote a banned user', 'USER_BANNED');

    const latest = await SellerApplicationModel.findOne({ userId }, null, { session })
      .sort({ createdAt: -1 })
      .lean()
      .exec();

    const decision = { status: 'APPROVED', decidedAt: new Date(), decidedBy: adminId } as const;
    if (latest) {
      await SellerApplicationModel.updateOne({ _id: latest._id }, { $set: decision }, { session });
    } else {
      await SellerApplicationModel.create([{ userId, ...decision }], { session });
    }

    const updated = await updateUser(
      userId,
      { role: 'SELLER', sellerStatus: 'APPROVED' },
      session,
    );
    await recordAudit(
      {
        actorId: adminId,
        action: 'USER_PROMOTED_TO_SELLER',
        targetType: 'user',
        targetId: userId,
      },
      session,
    );
    await createNotification(
      {
        recipientId: userId,
        type: 'SELLER_APPLICATION_APPROVED',
        title: 'Promoted to Verified Seller',
        message: 'An administrator promoted your account to an approved seller. You can now list products.',
        link: '/dashboard/seller',
      },
      session,
    );
    return updated;
  });

export const setUserVerification = async (userId: string, adminId: string, verified: boolean): Promise<SafeUser> =>
  withTransaction(async (session) => {
    if (userId === adminId) throw forbidden('Cannot change your own verification', 'SELF_VERIFICATION');
    const user = await getUserById(userId, session);
    if (user.role === 'ADMIN' || user.isBanned && verified) throw forbidden('This account cannot be verified', 'VERIFICATION_DENIED');
    const updated = await updateUser(userId, { isVerified: verified }, session);
    await recordAudit({ actorId: adminId, action: verified ? 'USER_VERIFIED' : 'USER_VERIFICATION_REVOKED',
      targetType: 'user', targetId: userId }, session);
    return updated;
  });
