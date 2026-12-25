import { createHash } from 'node:crypto';

import { env } from '../config/env.js';
import { ApiError, conflict, notFound } from '../lib/http-error.js';
import { withTransaction } from '../lib/transaction.js';
import { ListingModel } from '../models/listing.model.js';
import { OrderModel } from '../models/order.model.js';
import { PaymentModel } from '../models/payment.model.js';
import { recordAudit } from './audit.service.js';
import { createNotification } from './notification.service.js';

const gatewayFetch = (url: string, options: RequestInit = {}) => fetch(url, { ...options, signal: AbortSignal.timeout(15000) });

const gatewayError = () =>
  new ApiError(502, 'REFUND_GATEWAY_ERROR', 'Refund could not be confirmed. Check the provider before retrying.');

interface RefundResult {
  reference: string;
  complete: boolean;
  failed: boolean;
}

async function stripeRefund(payment: {
  _id: unknown; providerTransactionId?: string; refundReference?: string; amount: number;
}): Promise<RefundResult> {
  if (!env.stripeSecretKey) throw new ApiError(503, 'PAYMENT_GATEWAY_NOT_CONFIGURED', 'Stripe is not configured');
  const headers = { Authorization: `Bearer ${env.stripeSecretKey}` };
  let response: Response;
  if (payment.refundReference) {
    response = await gatewayFetch(`https://api.stripe.com/v1/refunds/${encodeURIComponent(payment.refundReference)}`, { headers });
  } else {
    if (!payment.providerTransactionId?.startsWith('cs_')) throw gatewayError();
    const sessionResponse = await gatewayFetch(
      `https://api.stripe.com/v1/checkout/sessions/${encodeURIComponent(payment.providerTransactionId)}`, { headers },
    );
    const session = await sessionResponse.json() as { payment_intent?: string };
    if (!sessionResponse.ok || !session.payment_intent?.startsWith('pi_')) throw gatewayError();
    response = await gatewayFetch('https://api.stripe.com/v1/refunds', {
      method: 'POST',
      headers: { ...headers, 'Content-Type': 'application/x-www-form-urlencoded', 'Idempotency-Key': `bechedaw-refund-${String(payment._id)}` },
      body: new URLSearchParams({ payment_intent: session.payment_intent, amount: String(payment.amount) }),
    });
  }
  const result = await response.json() as { id?: string; status?: string; amount?: number; currency?: string };
  if (!response.ok || !result.id || result.amount !== payment.amount || result.currency !== 'bdt') throw gatewayError();
  return { reference: result.id, complete: result.status === 'succeeded', failed: result.status === 'failed' || result.status === 'canceled' };
}

async function sslRefund(payment: {
  providerTransactionId?: string; refundReference?: string; transactionId: string; amount: number;
}): Promise<RefundResult> {
  if (!env.sslcommerzStoreId || !env.sslcommerzStorePassword) {
    throw new ApiError(503, 'PAYMENT_GATEWAY_NOT_CONFIGURED', 'SSLCommerz is not configured');
  }
  const base = env.sslcommerzIsLive ? 'https://securepay.sslcommerz.com' : 'https://sandbox.sslcommerz.com';
  const params = new URLSearchParams({
    store_id: env.sslcommerzStoreId, store_passwd: env.sslcommerzStorePassword, format: 'json',
  });
  if (payment.refundReference) {
    params.set('refund_ref_id', payment.refundReference);
    const response = await gatewayFetch(`${base}/validator/api/merchantTransIDvalidationAPI.php?${params}`);
    const result = await response.json() as {
      APIConnect?: string; status?: string; refund_ref_id?: string; trans_id?: string; tran_id?: string;
    };
    // SSLCommerz documents both spellings for the merchant transaction ID.
    const transactionId = result.trans_id ?? result.tran_id;
    if (!response.ok || result.APIConnect !== 'DONE' || result.refund_ref_id !== payment.refundReference ||
      transactionId !== payment.transactionId ||
      (result.trans_id && result.tran_id && result.trans_id !== result.tran_id)) throw gatewayError();
    return { reference: payment.refundReference, complete: result.status === 'refunded', failed: result.status === 'cancelled' };
  }
  if (!payment.providerTransactionId) throw gatewayError();
  params.set('bank_tran_id', payment.providerTransactionId);
  params.set('refund_trans_id', createHash('sha256').update(payment.transactionId).digest('hex').slice(0, 24));
  params.set('refund_amount', (payment.amount / 100).toFixed(2));
  params.set('refund_remarks', 'Bechedaw order refund');
  params.set('v', '1');
  const response = await gatewayFetch(`${base}/validator/api/merchantTransIDvalidationAPI.php?${params}`);
  const result = await response.json() as {
    APIConnect?: string; status?: string; refund_ref_id?: string; trans_id?: string; tran_id?: string; bank_tran_id?: string;
  };
  const transactionId = result.trans_id ?? result.tran_id;
  if (!response.ok || result.APIConnect !== 'DONE' || result.status !== 'success' || !result.refund_ref_id ||
    transactionId !== payment.transactionId || result.bank_tran_id !== payment.providerTransactionId ||
    (result.trans_id && result.tran_id && result.trans_id !== result.tran_id)) throw gatewayError();
  // The initiation response is not proof of settlement. Query the reference on the next request.
  return { reference: result.refund_ref_id, complete: false, failed: false };
}

export async function processRefund(paymentId: string, adminId: string, note?: string): Promise<void> {
  let payment = await PaymentModel.findById(paymentId).lean().exec();
  if (!payment) throw notFound('Payment not found');
  if (payment.status === 'REFUNDED') return;
  if (payment.status !== 'PAID') throw conflict('Only paid transactions can be refunded', 'INVALID_PAYMENT_STATE');

  // Configuration errors are known to occur before any provider request. Do not
  // claim the refund until the gateway can actually be contacted.
  if (payment.provider === 'STRIPE' ? !env.stripeSecretKey :
    !env.sslcommerzStoreId || !env.sslcommerzStorePassword) {
    throw new ApiError(503, 'PAYMENT_GATEWAY_NOT_CONFIGURED', 'Payment gateway is not configured');
  }

  if (!payment.refundState) {
    const claimed = await PaymentModel.findOneAndUpdate(
      { _id: paymentId, status: 'PAID', refundState: { $exists: false } },
      { $set: { refundState: 'REQUESTING', refundRequestedAt: new Date() } },
      { returnDocument: 'after' },
    ).lean().exec();
    if (!claimed) throw conflict('Refund already in progress', 'REFUND_IN_PROGRESS');
    payment = claimed;
  } else if (payment.refundState === 'FAILED' ||
    (payment.refundState === 'REQUESTING' &&
      (payment.provider !== 'STRIPE' || !payment.refundRequestedAt ||
        Date.now() - payment.refundRequestedAt.getTime() > 23 * 60 * 60 * 1000))) {
    throw conflict('Refund requires manual provider reconciliation before retrying', 'REFUND_RECONCILIATION_REQUIRED');
  }

  let result: RefundResult;
  try {
    result = payment.provider === 'STRIPE' ? await stripeRefund(payment) : await sslRefund(payment);
  } catch (error) {
    // Keep the claim on ambiguous failures. A second SSLCommerz initiation could refund twice.
    if (error instanceof ApiError) throw error;
    throw gatewayError();
  }
  await PaymentModel.updateOne(
    { _id: paymentId, status: 'PAID' },
    { $set: { refundReference: result.reference, refundState: result.failed ? 'FAILED' : 'PROCESSING' } },
  ).exec();
  if (result.failed) throw conflict('Provider reported a failed refund. Reconcile with the provider.', 'REFUND_FAILED');
  if (!result.complete) throw conflict('Refund is processing. Check again to refresh its status.', 'REFUND_PROCESSING');

  await withTransaction(async (session) => {
    const updated = await PaymentModel.findOneAndUpdate(
      { _id: paymentId, status: 'PAID' },
      { $set: { status: 'REFUNDED', refundState: 'SUCCEEDED', refundReference: result.reference } },
      { returnDocument: 'after', session },
    ).lean().exec();
    if (!updated) return;
    const order = await OrderModel.findOneAndUpdate(
      { _id: updated.order, paymentStatus: 'PAID' },
      { $set: { status: 'CANCELLED', paymentStatus: 'REFUNDED' },
        $push: { statusHistory: { status: 'CANCELLED', at: new Date(), changedBy: adminId,
          note: (note ? `Refunded: ${note}` : 'Provider refund confirmed').slice(0, 500) } } },
      { returnDocument: 'before', session },
    ).lean().exec();
    if (!order) throw conflict('Order requires refund reconciliation', 'REFUND_RECONCILIATION_REQUIRED');
    if (['PENDING', 'CONFIRMED', 'PROCESSING'].includes(order.status)) {
      for (const item of order.items) {
        await ListingModel.updateOne({ _id: item.listing }, { $inc: { stockQuantity: item.quantity }, $set: { isAvailable: true } }, { session }).exec();
      }
    }
    await recordAudit({ actorId: adminId, action: 'PAYMENT_REFUNDED', targetType: 'payment', targetId: paymentId, note }, session);
    await createNotification({ recipientId: String(order.buyer), type: 'PAYMENT_REFUNDED',
      title: `Refund confirmed — ${order.orderNumber}`, message: 'The payment provider confirmed your refund.',
      link: `/dashboard/user/orders/${String(order._id)}` }, session);
  });
}
