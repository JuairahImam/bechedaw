import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

import { Types } from 'mongoose';
import type { z } from 'zod';

import { env } from '../config/env.js';
import { ApiError, badRequest, conflict, forbidden, notFound } from '../lib/http-error.js';
import { withTransaction } from '../lib/transaction.js';
import { OrderModel } from '../models/order.model.js';
import { PaymentModel, type PaymentDocument, type SafeProviderResponse } from '../models/payment.model.js';
import { UserModel } from '../models/user.model.js';
import type { PaymentProvider, PaymentStatus, Role } from '../types/domain.js';
import type { adminPaymentQuerySchema, paymentQuerySchema } from '../validation/payment.schemas.js';
import { paginationMeta } from './listing.service.js';
import { createNotification } from './notification.service.js';
import { processRefund } from './refund.service.js';

type PaymentQuery = z.infer<typeof paymentQuerySchema>;
type AdminPaymentQuery = z.infer<typeof adminPaymentQuerySchema>;

export const getPaymentGateways = () => ({
  STRIPE: {
    configured: Boolean(env.stripeSecretKey && (env.nodeEnv !== 'production' || env.stripeWebhookSecret)),
    mode: env.stripeSecretKey.startsWith('sk_test_') ? 'sandbox' : env.stripeSecretKey.startsWith('sk_live_') ? 'live' : 'unknown',
  },
  SSLCOMMERZ: {
    configured: Boolean(env.sslcommerzStoreId && env.sslcommerzStorePassword),
    mode: env.sslcommerzIsLive ? 'live' : 'sandbox',
  },
});

const generateTransactionId = (): string =>
  `BD-TXN-${Date.now()}-${randomBytes(4).toString('hex').toUpperCase()}`;

const isDuplicateKeyError = (error: unknown): boolean =>
  typeof error === 'object' && error !== null && (error as { code?: number }).code === 11000;

interface PaymentViewDoc extends Omit<PaymentDocument, 'order' | 'buyer' | 'seller'> {
  _id: unknown;
  order: unknown;
  buyer: unknown;
  seller: unknown;
}

const refInfo = (value: unknown) => {
  if (value && typeof value === 'object' && '_id' in value) {
    const ref = value as {
      _id: unknown;
      name?: string;
      email?: string;
      businessName?: string;
      orderNumber?: string;
      status?: string;
    };
    return {
      id: String(ref._id),
      ...(ref.name ? { name: ref.name } : {}),
      ...(ref.email ? { email: ref.email } : {}),
      ...(ref.businessName ? { businessName: ref.businessName } : {}),
      ...(ref.orderNumber ? { orderNumber: ref.orderNumber } : {}),
      ...(ref.status ? { status: ref.status } : {}),
    };
  }
  return String(value);
};

export const toPaymentView = (doc: PaymentViewDoc) => ({
  id: String(doc._id),
  order: refInfo(doc.order),
  buyer: refInfo(doc.buyer),
  seller: refInfo(doc.seller),
  provider: doc.provider,
  transactionId: doc.transactionId,
  ...(doc.providerTransactionId ? { providerTransactionId: doc.providerTransactionId } : {}),
  amount: doc.amount,
  currency: doc.currency,
  status: doc.status,
  ...(doc.verifiedAt ? { verifiedAt: doc.verifiedAt } : {}),
  ...(doc.refundState ? { refundState: doc.refundState } : {}),
  ...(doc.refundReference ? { refundReference: doc.refundReference } : {}),
  ...(doc.failureReason ? { failureReason: doc.failureReason } : {}),
  ...(doc.providerResponse ? { providerResponse: doc.providerResponse } : {}),
  createdAt: doc.createdAt,
  updatedAt: doc.updatedAt,
});

const createStripeCheckoutSession = async (params: {
  orderId: string;
  orderNumber: string;
  transactionId: string;
  amountPaisa: number;
  buyerEmail?: string;
}): Promise<{ id: string; url: string }> => {
  if (!env.stripeSecretKey) {
    throw new ApiError(503, 'PAYMENT_GATEWAY_NOT_CONFIGURED', 'Stripe is not configured on the server');
  }

  const form = new URLSearchParams();
  form.set('mode', 'payment');
  form.set('client_reference_id', params.orderId);
  form.set('metadata[orderId]', params.orderId);
  form.set('metadata[transactionId]', params.transactionId);
  form.set(
    'success_url',
    `${env.clientUrl}/dashboard/user/orders/${params.orderId}?payment=success&session_id={CHECKOUT_SESSION_ID}`,
  );
  form.set(
    'cancel_url',
    `${env.clientUrl}/dashboard/user/orders/${params.orderId}?payment=cancelled&transaction_id=${params.transactionId}`,
  );
  form.set('line_items[0][quantity]', '1');
  form.set('line_items[0][price_data][currency]', 'bdt');
  form.set('line_items[0][price_data][unit_amount]', String(params.amountPaisa));
  form.set('line_items[0][price_data][product_data][name]', `Bechedaw Order ${params.orderNumber}`);
  if (params.buyerEmail) {
    form.set('customer_email', params.buyerEmail);
  }

  const response = await fetch('https://api.stripe.com/v1/checkout/sessions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${env.stripeSecretKey}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: form.toString(),
  });

  const payload = (await response.json()) as {
    id?: string;
    url?: string;
    error?: { message?: string };
  };

  if (!response.ok || !payload.id || !payload.url) {
    throw new ApiError(
      502,
      'STRIPE_SESSION_FAILED',
      payload.error?.message ?? 'Unable to initialize Stripe checkout session',
    );
  }

  return { id: payload.id, url: payload.url };
};

const createSslcommerzSession = async (params: {
  orderId: string;
  orderNumber: string;
  transactionId: string;
  amountPaisa: number;
  buyerName: string;
  buyerEmail: string;
  buyerPhone: string;
  address: string;
  city: string;
}): Promise<{ sessionkey?: string; GatewayPageURL: string }> => {
  if (!env.sslcommerzStoreId || !env.sslcommerzStorePassword) {
    throw new ApiError(
      503,
      'PAYMENT_GATEWAY_NOT_CONFIGURED',
      'SSLCommerz is not configured on the server',
    );
  }

  const baseUrl = env.sslcommerzIsLive
    ? 'https://securepay.sslcommerz.com'
    : 'https://sandbox.sslcommerz.com';

  const callbackBase = `${env.betterAuthUrl}/api/v1/payments/sslcommerz/callback`;
  const form = new URLSearchParams({
    store_id: env.sslcommerzStoreId,
    store_passwd: env.sslcommerzStorePassword,
    total_amount: (params.amountPaisa / 100).toFixed(2),
    currency: 'BDT',
    tran_id: params.transactionId,
    success_url: `${callbackBase}?outcome=success`,
    fail_url: `${callbackBase}?outcome=fail`,
    cancel_url: `${callbackBase}?outcome=cancel`,
    ipn_url: `${callbackBase}?outcome=ipn`,
    shipping_method: 'Courier',
    product_name: `Order ${params.orderNumber}`,
    product_category: 'Marketplace',
    product_profile: 'general',
    cus_name: params.buyerName,
    cus_email: params.buyerEmail,
    cus_add1: params.address,
    cus_city: params.city,
    cus_country: 'Bangladesh',
    cus_phone: params.buyerPhone,
    ship_name: params.buyerName,
    ship_add1: params.address,
    ship_city: params.city,
    ship_country: 'Bangladesh',
    value_a: params.orderId,
  });

  const response = await fetch(`${baseUrl}/gwprocess/v4/api.php`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: form.toString(),
  });

  const payload = (await response.json()) as {
    status?: string;
    failedreason?: string;
    sessionkey?: string;
    GatewayPageURL?: string;
  };

  if (!response.ok || payload.status !== 'SUCCESS' || !payload.GatewayPageURL) {
    throw new ApiError(
      502,
      'SSLCOMMERZ_INIT_FAILED',
      payload.failedreason ?? 'Unable to initialize SSLCommerz payment session',
    );
  }

  return { sessionkey: payload.sessionkey, GatewayPageURL: payload.GatewayPageURL };
};

export const initiatePayment = async (
  buyerId: string,
  buyerEmail: string,
  buyerName: string,
  orderId: string,
  provider: PaymentProvider,
) => {
  const order = await OrderModel.findById(orderId).lean().exec();
  if (!order) throw notFound('Order not found');

  if (String(order.buyer) !== buyerId) {
    throw forbidden('Only the order buyer can initiate payment', 'ORDER_ACCESS_DENIED');
  }

  if (order.status !== 'PENDING') {
    throw conflict(
      `Order in status ${order.status} cannot be paid`,
      'ORDER_NOT_PAYABLE',
    );
  }

  if (order.paymentStatus === 'PAID') {
    throw conflict('Order has already been paid', 'PAYMENT_ALREADY_COMPLETED');
  }

  const existingPaid = await PaymentModel.findOne({ order: order._id, status: 'PAID' }).lean().exec();
  if (existingPaid) {
    throw conflict('Order has already been paid', 'PAYMENT_ALREADY_COMPLETED');
  }

  const active = await PaymentModel.findOne({ order: order._id, $or: [{ checkoutActive: true }, { status: 'PENDING', checkoutActive: { $exists: false } }] }).lean().exec();
  if (active) {
    if (active.provider === provider && active.checkoutUrl && active.checkoutSessionId) {
      return { payment: toPaymentView(active as unknown as PaymentViewDoc), checkoutUrl: active.checkoutUrl, sessionId: active.checkoutSessionId };
    }
    throw conflict('A payment session is already active. Finish it or contact support for reconciliation.', 'PAYMENT_IN_PROGRESS');
  }
  if (!getPaymentGateways()[provider].configured) {
    throw new ApiError(503, 'PAYMENT_GATEWAY_NOT_CONFIGURED', 'Online payment is temporarily unavailable. Please contact support.');
  }
  const transactionId = generateTransactionId();
  let payment: PaymentDocument & { _id: Types.ObjectId };
  try {
    const created = await PaymentModel.create({
      order: order._id, buyer: order.buyer, seller: order.seller, provider,
      transactionId, amount: order.totalAmount, currency: order.currency,
      status: 'PENDING', checkoutActive: true,
    });
    payment = created;
  } catch (error) {
    if (isDuplicateKeyError(error)) throw conflict('A payment session is already active', 'PAYMENT_IN_PROGRESS');
    throw error;
  }

  try {
    if (provider === 'STRIPE') {
      const session = await createStripeCheckoutSession({
        orderId,
        orderNumber: order.orderNumber,
        transactionId,
        amountPaisa: order.totalAmount,
        buyerEmail,
      });

      const updated = await PaymentModel.findByIdAndUpdate(
        payment._id,
        {
          $set: {
            providerTransactionId: session.id,
            checkoutUrl: session.url,
            checkoutSessionId: session.id,
            providerResponse: { providerReference: session.id, status: 'open' },
          },
        },
        { returnDocument: 'after' },
      )
        .lean()
        .exec();

      return {
        payment: toPaymentView(updated as unknown as PaymentViewDoc),
        checkoutUrl: session.url,
        sessionId: session.id,
      };
    }

    const sslSession = await createSslcommerzSession({
      orderId,
      orderNumber: order.orderNumber,
      transactionId,
      amountPaisa: order.totalAmount,
      buyerName: buyerName || order.deliveryAddress.recipient,
      buyerEmail: buyerEmail || 'buyer@bechedaw.com',
      buyerPhone: order.deliveryAddress.phone,
      address: order.deliveryAddress.address,
      city: order.deliveryAddress.district ?? order.deliveryAddress.division ?? 'Dhaka',
    });

    const updated = await PaymentModel.findByIdAndUpdate(
      payment._id,
      {
        $set: {
          ...(sslSession.sessionkey ? { providerTransactionId: sslSession.sessionkey } : {}),
          checkoutUrl: sslSession.GatewayPageURL,
          checkoutSessionId: sslSession.sessionkey,
          providerResponse: {
            providerReference: sslSession.sessionkey,
            status: 'INITIATED',
          },
        },
      },
      { returnDocument: 'after' },
    )
      .lean()
      .exec();

    return {
      payment: toPaymentView(updated as unknown as PaymentViewDoc),
      checkoutUrl: sslSession.GatewayPageURL,
      sessionId: sslSession.sessionkey,
    };
  } catch {
    // A timeout can occur after the gateway created a session. Keep the lock
    // until an operator reconciles the attempt with the provider.
    await PaymentModel.updateOne(
      { _id: payment._id },
      { $set: { failureReason: 'Gateway initialization unconfirmed; reconciliation required' } },
    ).exec();
    throw new ApiError(502, 'PAYMENT_RECONCILIATION_REQUIRED', 'Payment initialization could not be confirmed. Contact support before retrying.');
  }
};

/**
 * Shared server-side payment completion helper. Enforces exact amount match,
 * idempotency, and the partial unique index on { order, status: 'PAID' }.
 */
export const completeVerifiedPayment = async (input: {
  transactionId: string;
  provider: PaymentProvider;
  providerTransactionId?: string;
  verifiedAmountPaisa: number;
  providerResponse?: SafeProviderResponse;
}) =>
  withTransaction(async (session) => {
    const payment = await PaymentModel.findOne(
      { transactionId: input.transactionId, provider: input.provider },
      null,
      { session },
    )
      .lean()
      .exec();

    if (!payment) {
      throw notFound('Payment transaction not found', 'PAYMENT_NOT_FOUND');
    }

    if (payment.status === 'PAID' || payment.status === 'REFUNDED') {
      return toPaymentView(payment as unknown as PaymentViewDoc);
    }

    if (input.verifiedAmountPaisa !== payment.amount) {
      await PaymentModel.updateOne(
        { _id: payment._id },
        {
          $set: {
            status: 'FAILED',
            failureReason: 'Verified amount does not match order total',
            ...(input.providerResponse ? { providerResponse: input.providerResponse } : {}),
          },
        },
        { session },
      ).exec();
      throw badRequest('Verified payment amount mismatch', 'AMOUNT_MISMATCH');
    }

    const order = await OrderModel.findById(payment.order, null, { session }).lean().exec();
    if (!order) throw notFound('Order not found');
    if (order.status === 'CANCELLED' || order.status === 'REJECTED') {
      throw conflict('Cannot complete payment for a cancelled or rejected order', 'ORDER_NOT_PAYABLE');
    }

    let updatedPayment;
    try {
      updatedPayment = await PaymentModel.findOneAndUpdate(
        { _id: payment._id, status: { $ne: 'PAID' } },
        {
          $set: {
            status: 'PAID',
            checkoutActive: false,
            verifiedAt: new Date(),
            ...(input.providerTransactionId
              ? { providerTransactionId: input.providerTransactionId }
              : {}),
            ...(input.providerResponse ? { providerResponse: input.providerResponse } : {}),
          },
          ...(input.provider === 'SSLCOMMERZ' && !input.providerTransactionId ? { $unset: { providerTransactionId: 1 } } : {}),
        },
        { returnDocument: 'after', session },
      )
        .lean()
        .exec();
    } catch (error) {
      if (isDuplicateKeyError(error)) {
        throw conflict('A successful payment already exists for this order', 'PAYMENT_ALREADY_COMPLETED');
      }
      throw error;
    }

    if (!updatedPayment) {
      throw conflict('Payment was already processed', 'PAYMENT_ALREADY_COMPLETED');
    }

    const nextOrderStatus = order.status === 'PENDING' ? 'CONFIRMED' : order.status;
    await OrderModel.updateOne(
      { _id: order._id },
      {
        $set: {
          paymentStatus: 'PAID',
          status: nextOrderStatus,
        },
        ...(order.status === 'PENDING'
          ? {
              $push: {
                statusHistory: {
                  status: 'CONFIRMED',
                  at: new Date(),
                  note: `Payment verified (${input.provider}: ${input.transactionId})`,
                },
              },
            }
          : {}),
      },
      { session },
    ).exec();

    await createNotification(
        {
          recipientId: String(order.buyer),
          type: 'PAYMENT_SUCCEEDED',
          title: `Payment Successful — ${order.orderNumber}`,
          message: `Your payment of BDT ${(payment.amount / 100).toFixed(2)} for order ${order.orderNumber} has been verified.`,
          link: `/dashboard/user/orders/${String(order._id)}`,
        },
        session,
    );
    await createNotification(
        {
          recipientId: String(order.seller),
          type: 'PAYMENT_SUCCEEDED',
          title: `Order Paid — ${order.orderNumber}`,
          message: `Payment received for order ${order.orderNumber}. Please prepare shipment.`,
          link: `/dashboard/seller/sales`,
        },
        session,
    );

    return toPaymentView(updatedPayment as unknown as PaymentViewDoc);
  });

export const markPaymentFailed = async (
  transactionId: string,
  provider: PaymentProvider,
  status: 'FAILED' | 'CANCELLED',
  reason: string,
  providerResponse?: SafeProviderResponse,
) => {
  const payment = await PaymentModel.findOne({ transactionId, provider }).lean().exec();
  if (!payment) throw notFound('Payment transaction not found', 'PAYMENT_NOT_FOUND');
  if (payment.status === 'PAID' || payment.status === 'REFUNDED') {
    throw conflict('Cannot fail an already paid transaction', 'PAYMENT_ALREADY_COMPLETED');
  }

  const updated = await PaymentModel.findOneAndUpdate(
    { _id: payment._id, status: { $nin: ['PAID', 'REFUNDED'] } },
    {
      $set: {
        status,
        failureReason: reason.slice(0, 500),
        ...(providerResponse ? { providerResponse } : {}),
      },
    },
    { returnDocument: 'after' },
  )
    .lean()
    .exec();

  if (!updated) throw conflict('Payment status changed concurrently', 'PAYMENT_ALREADY_COMPLETED');

  await OrderModel.updateOne(
    { _id: payment.order, paymentStatus: { $ne: 'PAID' } },
    { $set: { paymentStatus: status } },
  ).exec();

  return toPaymentView(updated as unknown as PaymentViewDoc);
};

export const verifyStripeWebhookSignature = (
  rawBody: Buffer,
  signatureHeader: string | undefined,
  secret: string,
): boolean => {
  if (!signatureHeader || !secret) return false;
  const parts = new Map<string, string>();
  for (const segment of signatureHeader.split(',')) {
    const [key, value] = segment.split('=');
    if (key && value) parts.set(key.trim(), value.trim());
  }
  const timestamp = parts.get('t');
  const signature = parts.get('v1');
  if (!timestamp || !signature) return false;

  const expected = createHmac('sha256', secret)
    .update(`${timestamp}.${rawBody.toString('utf8')}`)
    .digest('hex');

  const sigBuf = Buffer.from(signature, 'utf8');
  const expBuf = Buffer.from(expected, 'utf8');
  if (sigBuf.length !== expBuf.length) return false;
  return timingSafeEqual(sigBuf, expBuf);
};

export const handleStripeWebhook = async (rawBody: Buffer, signatureHeader: string | undefined) => {
  if (!env.stripeWebhookSecret) {
    throw new ApiError(503, 'PAYMENT_GATEWAY_NOT_CONFIGURED', 'Stripe webhook secret is not configured');
  }
  if (!verifyStripeWebhookSignature(rawBody, signatureHeader, env.stripeWebhookSecret)) {
    throw badRequest('Invalid Stripe webhook signature', 'INVALID_WEBHOOK_SIGNATURE');
  }

  const event = JSON.parse(rawBody.toString('utf8')) as {
    type?: string;
    data?: {
      object?: {
        id?: string;
        payment_status?: string;
        amount_total?: number;
        currency?: string;
        metadata?: { transactionId?: string; orderId?: string };
      };
    };
  };

  const sessionObj = event.data?.object;
  const transactionId = sessionObj?.metadata?.transactionId;
  if (!transactionId) {
    return { received: true, ignored: true };
  }

  if (event.type === 'checkout.session.completed' && sessionObj?.payment_status === 'paid') {
    if (sessionObj.currency?.toLowerCase() !== 'bdt') throw badRequest('Unexpected payment currency', 'CURRENCY_MISMATCH');
    const payment = await completeVerifiedPayment({
      transactionId,
      provider: 'STRIPE',
      providerTransactionId: sessionObj.id,
      verifiedAmountPaisa: Number(sessionObj.amount_total ?? 0),
      providerResponse: {
        providerReference: sessionObj.id,
        status: sessionObj.payment_status,
        amount: String(sessionObj.amount_total ?? 0),
        currency: (sessionObj.currency ?? 'bdt').toUpperCase(),
      },
    });
    return { received: true, payment };
  }

  if (event.type === 'checkout.session.expired') {
    const payment = await markPaymentFailed(
      transactionId,
      'STRIPE',
      'CANCELLED',
      'Stripe checkout session expired',
      { providerReference: sessionObj?.id, status: 'expired' },
    );
    await PaymentModel.updateOne({ transactionId, provider: 'STRIPE', status: 'CANCELLED' }, { $set: { checkoutActive: false } });
    return { received: true, payment };
  }

  return { received: true, ignored: true };
};

export const verifyStripeSession = async (buyerId: string, sessionId: string) => {
  if (!env.stripeSecretKey) {
    throw new ApiError(503, 'PAYMENT_GATEWAY_NOT_CONFIGURED', 'Stripe is not configured on the server');
  }

  const response = await fetch(
    `https://api.stripe.com/v1/checkout/sessions/${encodeURIComponent(sessionId)}`,
    {
      headers: { Authorization: `Bearer ${env.stripeSecretKey}` },
    },
  );

  const sessionObj = (await response.json()) as {
    id?: string;
    payment_status?: string;
    amount_total?: number;
    currency?: string;
    metadata?: { transactionId?: string; orderId?: string };
    error?: { message?: string };
  };

  if (!response.ok || !sessionObj.id) {
    throw new ApiError(
      502,
      'STRIPE_VERIFY_FAILED',
      sessionObj.error?.message ?? 'Unable to verify Stripe session',
    );
  }

  const transactionId = sessionObj.metadata?.transactionId;
  if (!transactionId) {
    throw badRequest('Missing transaction reference in Stripe session', 'INVALID_SESSION');
  }

  const existing = await PaymentModel.findOne({ transactionId }).lean().exec();
  if (!existing) throw notFound('Payment transaction not found');
  if (String(existing.buyer) !== buyerId) {
    throw forbidden('You do not have access to this payment', 'PAYMENT_ACCESS_DENIED');
  }

  if (sessionObj.currency?.toLowerCase() !== 'bdt') throw badRequest('Unexpected payment currency', 'CURRENCY_MISMATCH');

  if (sessionObj.payment_status !== 'paid') {
    throw conflict('Stripe checkout session is not paid yet', 'PAYMENT_NOT_PAID');
  }

  return completeVerifiedPayment({
    transactionId,
    provider: 'STRIPE',
    providerTransactionId: sessionObj.id,
    verifiedAmountPaisa: Number(sessionObj.amount_total ?? 0),
    providerResponse: {
      providerReference: sessionObj.id,
      status: sessionObj.payment_status,
      amount: String(sessionObj.amount_total ?? 0),
      currency: (sessionObj.currency ?? 'bdt').toUpperCase(),
    },
  });
};

export const handleSslcommerzCallback = async (
  outcome: string,
  body: Record<string, unknown>,
): Promise<{ redirectUrl?: string; status: PaymentStatus; transactionId?: string }> => {
  const tranId = typeof body.tran_id === 'string' ? body.tran_id : '';
  const valId = typeof body.val_id === 'string' ? body.val_id : '';
  const orderId = typeof body.value_a === 'string' ? body.value_a : '';

  if (!tranId) {
    throw badRequest('Missing SSLCommerz transaction id', 'INVALID_CALLBACK');
  }

  if (outcome === 'fail' || outcome === 'cancel') {
    const mapped = outcome === 'cancel' ? 'CANCELLED' : 'FAILED';
    // Browser callbacks are unauthenticated. Keep the checkout locked until provider reconciliation.
    return {
      status: mapped,
      transactionId: tranId,
      ...(orderId
        ? { redirectUrl: `${env.clientUrl}/dashboard/user/orders/${orderId}?payment=${outcome}` }
        : {}),
    };
  }

  if (!env.sslcommerzStoreId || !env.sslcommerzStorePassword) {
    throw new ApiError(
      503,
      'PAYMENT_GATEWAY_NOT_CONFIGURED',
      'SSLCommerz is not configured on the server',
    );
  }
  if (!valId) {
    throw badRequest('Missing SSLCommerz validation id', 'INVALID_CALLBACK');
  }

  const baseUrl = env.sslcommerzIsLive
    ? 'https://securepay.sslcommerz.com'
    : 'https://sandbox.sslcommerz.com';

  const validateUrl =
    `${baseUrl}/validator/api/validationserverAPI.php?val_id=${encodeURIComponent(valId)}` +
    `&store_id=${encodeURIComponent(env.sslcommerzStoreId)}` +
    `&store_passwd=${encodeURIComponent(env.sslcommerzStorePassword)}&format=json`;

  const response = await fetch(validateUrl);
  const validated = (await response.json()) as {
    status?: string;
    tran_id?: string;
    val_id?: string;
    amount?: string;
    currency?: string;
    bank_tran_id?: string;
  };

  if (
    !response.ok ||
    (validated.status !== 'VALID' && validated.status !== 'VALIDATED') ||
    validated.tran_id !== tranId || (validated.currency ?? '').toUpperCase() !== 'BDT'
  ) {
    // An invalid validation response does not establish that the original checkout is closed.
    return {
      status: 'FAILED',
      transactionId: tranId,
      ...(orderId
        ? { redirectUrl: `${env.clientUrl}/dashboard/user/orders/${orderId}?payment=failed` }
        : {}),
    };
  }

  const verifiedAmountPaisa = Math.round(Number(validated.amount ?? 0) * 100);
  await completeVerifiedPayment({
    transactionId: tranId,
    provider: 'SSLCOMMERZ',
    ...(validated.bank_tran_id ? { providerTransactionId: validated.bank_tran_id } : {}),
    verifiedAmountPaisa,
    providerResponse: {
      providerReference: valId,
      status: validated.status,
      amount: validated.amount,
      currency: validated.currency ?? 'BDT',
    },
  });

  return {
    status: 'PAID',
    transactionId: tranId,
    ...(orderId
      ? { redirectUrl: `${env.clientUrl}/dashboard/user/orders/${orderId}?payment=success` }
      : {}),
  };
};

const listPaymentsForFilter = async (filter: Record<string, unknown>, query: PaymentQuery) => {
  const [docs, total] = await Promise.all([
    PaymentModel.find(filter)
      .populate('order', 'orderNumber status')
      .populate('buyer', 'name email')
      .populate('seller', 'name businessName')
      .sort({ createdAt: -1, _id: -1 })
      .skip((query.page - 1) * query.limit)
      .limit(query.limit)
      .lean()
      .exec(),
    PaymentModel.countDocuments(filter).exec(),
  ]);

  return {
    items: docs.map((doc) => toPaymentView(doc as unknown as PaymentViewDoc)),
    pagination: paginationMeta(query.page, query.limit, total),
  };
};

export const listMyPayments = async (buyerId: string, query: PaymentQuery) => {
  const filter: Record<string, unknown> = { buyer: new Types.ObjectId(buyerId) };
  if (query.status) filter.status = query.status;
  if (query.provider) filter.provider = query.provider;
  return listPaymentsForFilter(filter, query);
};

export const listSellerPayments = async (sellerId: string, query: PaymentQuery) => {
  const filter: Record<string, unknown> = { seller: new Types.ObjectId(sellerId) };
  if (query.status) filter.status = query.status;
  if (query.provider) filter.provider = query.provider;
  return listPaymentsForFilter(filter, query);
};

export const listOrderPayments = async (orderId: string, actorId: string, actorRole: Role) => {
  const order = await OrderModel.findById(orderId).lean().exec();
  if (!order) throw notFound('Order not found');
  if (
    actorRole !== 'ADMIN' &&
    String(order.buyer) !== actorId &&
    String(order.seller) !== actorId
  ) {
    throw forbidden('You do not have access to this order', 'ORDER_ACCESS_DENIED');
  }

  const docs = await PaymentModel.find({ order: order._id })
    .populate('order', 'orderNumber status')
    .populate('buyer', 'name email')
    .populate('seller', 'name businessName')
    .sort({ createdAt: -1 })
    .lean()
    .exec();

  return docs.map((doc) => toPaymentView(doc as unknown as PaymentViewDoc));
};

export const getPaymentReceipt = async (paymentId: string, actorId: string, actorRole: Role) => {
  const payment = await PaymentModel.findById(paymentId)
    .populate('order')
    .populate('buyer', 'name email')
    .populate('seller', 'name businessName')
    .lean()
    .exec();

  if (!payment) throw notFound('Payment not found');
  const buyerId = String((payment.buyer as { _id?: unknown })?._id ?? payment.buyer);
  const sellerId = String((payment.seller as { _id?: unknown })?._id ?? payment.seller);

  if (actorRole !== 'ADMIN' && actorId !== buyerId && actorId !== sellerId) {
    throw forbidden('You do not have access to this receipt', 'PAYMENT_ACCESS_DENIED');
  }

  if (payment.status !== 'PAID') {
    throw conflict('Receipts are only available for paid transactions', 'PAYMENT_NOT_PAID');
  }

  const order = payment.order as unknown as {
    _id: unknown;
    orderNumber: string;
    subtotal: number;
    deliveryFee: number;
    totalAmount: number;
    deliveryAddress: unknown;
    items: Array<{ title: string; unitPrice: number; quantity: number; lineTotal: number }>;
  };

  return {
    receiptNumber: `RCPT-${payment.transactionId}`,
    transactionId: payment.transactionId,
    provider: payment.provider,
    paidAt: payment.verifiedAt ?? payment.updatedAt,
    currency: payment.currency,
    amount: payment.amount,
    amountFormatted: `BDT ${(payment.amount / 100).toFixed(2)}`,
    order: {
      id: String(order._id),
      orderNumber: order.orderNumber,
      subtotal: order.subtotal,
      deliveryFee: order.deliveryFee,
      totalAmount: order.totalAmount,
      deliveryAddress: order.deliveryAddress,
      items: order.items,
    },
    buyer: refInfo(payment.buyer),
    seller: refInfo(payment.seller),
  };
};

export const listAdminTransactions = async (query: AdminPaymentQuery) => {
  const filter: Record<string, unknown> = {};
  if (query.status) filter.status = query.status;
  if (query.provider) filter.provider = query.provider;
  if (query.from || query.to) {
    const createdAt: Record<string, Date> = {};
    if (query.from) createdAt.$gte = new Date(query.from);
    if (query.to) createdAt.$lte = new Date(query.to);
    filter.createdAt = createdAt;
  }
  if (query.search) {
    const escaped = query.search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const pattern = new RegExp(escaped, 'i');
    const [matchingUsers, matchingOrders] = await Promise.all([
      UserModel.find({
        $or: [{ name: pattern }, { email: pattern }, { businessName: pattern }],
      })
        .select('_id')
        .lean()
        .exec(),
      OrderModel.find({ orderNumber: pattern }).select('_id').lean().exec(),
    ]);

    const userIds = matchingUsers.map((user) => new Types.ObjectId(String(user._id)));
    const orderIds = matchingOrders.map((order) => new Types.ObjectId(String(order._id)));

    filter.$or = [
      { transactionId: pattern },
      { providerTransactionId: pattern },
      ...(userIds.length > 0
        ? [{ buyer: { $in: userIds } }, { seller: { $in: userIds } }]
        : []),
      ...(orderIds.length > 0 ? [{ order: { $in: orderIds } }] : []),
    ];
  }
  return listPaymentsForFilter(filter, query);
};

export const getAdminTransaction = async (paymentId: string) => {
  const doc = await PaymentModel.findById(paymentId)
    .populate('order', 'orderNumber status totalAmount')
    .populate('buyer', 'name email')
    .populate('seller', 'name businessName')
    .lean()
    .exec();

  if (!doc) throw notFound('Transaction not found');
  return toPaymentView(doc as unknown as PaymentViewDoc);
};

export const refundTransaction = async (paymentId: string, adminId: string, note?: string) => {
  await processRefund(paymentId, adminId, note);
  return getAdminTransaction(paymentId);
};
