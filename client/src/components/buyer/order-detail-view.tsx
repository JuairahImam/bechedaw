'use client';

import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  CreditCard,
  MapPin,
  Printer,
  ReceiptText,
  Star,
  Truck,
  XCircle,
} from 'lucide-react';
import Link from 'next/link';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';

import { AuthGuard } from '@/components/auth-guard';
import { useAuth } from '@/components/providers/auth-provider';
import { useToast } from '@/components/providers/toast-provider';
import { Button, buttonClasses } from '@/components/ui/button';
import { Badge, Card, StatusBadge } from '@/components/ui/card';
import { Alert, ErrorState, LoadingBlock } from '@/components/ui/feedback';
import { Modal } from '@/components/ui/modal';
import { StarRating } from '@/components/ui/star-rating';
import { apiFetch } from '@/lib/api';
import { formatBdt, formatDateTime, errorMessage, refId, refName } from '@/lib/format';
import { usePaymentGateways } from '@/lib/payment-gateways';
import { useApiData } from '@/lib/hooks';
import type {
  Order,
  Payment,
  PaymentProvider,
  Receipt,
  Review,
} from '@/lib/types';

type NoticeTone = 'info' | 'success' | 'warning' | 'error';

interface PaymentNotice {
  tone: NoticeTone;
  message: string;
}

const PAYMENT_PARAM_NOTICES: Record<string, PaymentNotice> = {
  success: {
    tone: 'success',
    message: 'Payment successful! Thank you for shopping on Bechedaw.',
  },
  cancel: {
    tone: 'info',
    message: 'Payment was cancelled. Your order is saved — you can try paying again below.',
  },
  cancelled: {
    tone: 'info',
    message: 'Payment was cancelled. Your order is saved — you can try paying again below.',
  },
  fail: {
    tone: 'error',
    message: 'The payment attempt failed. You can retry the payment below.',
  },
  failed: {
    tone: 'error',
    message: 'The payment attempt failed. You can retry the payment below.',
  },
  init_failed: {
    tone: 'warning',
    message:
      'Your order was placed, but the online payment gateway could not be started. You can retry payment below once the gateway is available.',
  },
};

function OrderDetailContent() {
  const params = useParams<{ id: string }>();
  const orderId = typeof params.id === 'string' ? params.id : params.id?.[0] ?? '';
  const router = useRouter();
  const searchParams = useSearchParams();
  const { profile } = useAuth();
  const { success, error: toastError } = useToast();

  const orderState = useApiData<{ order: Order }>(orderId ? `/api/v1/orders/${orderId}` : null);
  const paymentsState = useApiData<{ items: Payment[] }>(
    orderId ? `/api/v1/payments/order/${orderId}` : null,
  );
  const myReviewsState = useApiData<{ items: Review[] }>('/api/v1/reviews/my?limit=100');
  const { reload: reloadOrder } = orderState;
  const { reload: reloadPayments } = paymentsState;
  const { reload: reloadReviews } = myReviewsState;

  const order = orderState.data?.order ?? null;
  const payments = paymentsState.data?.items ?? [];

  const paymentParam = searchParams.get('payment');
  const sessionId = searchParams.get('session_id');
  const [verifyNotice, setVerifyNotice] = useState<PaymentNotice | null>(null);
  const [verifyError, setVerifyError] = useState<string | null>(null);
  const [verifying, setVerifying] = useState(false);
  const verifyAttempted = useRef(false);

  const reloadAll = useCallback(() => {
    reloadOrder();
    reloadPayments();
    reloadReviews();
  }, [reloadOrder, reloadPayments, reloadReviews]);

  const cleanPaymentParams = useCallback(() => {
    const next = new URLSearchParams(searchParams.toString());
    next.delete('payment');
    next.delete('session_id');
    const qs = next.toString();
    router.replace(
      qs ? `/dashboard/user/orders/${orderId}?${qs}` : `/dashboard/user/orders/${orderId}`,
    );
  }, [orderId, router, searchParams]);

  const verifyStripe = useCallback(
    async (sid: string) => {
      setVerifying(true);
      setVerifyError(null);
      try {
        await apiFetch('/api/v1/payments/stripe/verify', {
          method: 'POST',
          body: JSON.stringify({ sessionId: sid }),
        });
        setVerifyNotice({
          tone: 'success',
          message: 'Payment confirmed! Your order is now marked as paid.',
        });
        reloadAll();
        success('Payment confirmed');
        cleanPaymentParams();
      } catch (err) {
        const message = errorMessage(err);
        setVerifyError(message);
        setVerifyNotice({
          tone: 'error',
          message: `We could not verify your payment yet: ${message}`,
        });
      } finally {
        setVerifying(false);
      }
    },
    [reloadAll, cleanPaymentParams, success],
  );

  useEffect(() => {
    if (paymentParam === 'success' && sessionId) {
      if (verifyAttempted.current) return;
      verifyAttempted.current = true;
      void verifyStripe(sessionId);
      return;
    }
    if (paymentParam) reloadAll();
  }, [paymentParam, sessionId, verifyStripe, reloadAll]);

  const urlNotice =
    paymentParam === 'success' && sessionId
      ? null
      : ((paymentParam ? PAYMENT_PARAM_NOTICES[paymentParam] : null) ?? null);
  const notice = verifyNotice ?? urlNotice;

  // Action states
  const [acting, setActing] = useState(false);
  const [payProvider, setPayProvider] = useState<PaymentProvider>('STRIPE');
  const [paying, setPaying] = useState(false);
  const gatewayState = usePaymentGateways(payProvider);
  const [payError, setPayError] = useState<string | null>(null);
  const [cancelOpen, setCancelOpen] = useState(false);

  // Review form
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [reviewSubmitting, setReviewSubmitting] = useState(false);

  // Receipt modal
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const [receiptLoading, setReceiptLoading] = useState(false);
  const [receiptOpen, setReceiptOpen] = useState(false);

  if (orderState.loading && !order) {
    return <LoadingBlock label="Loading order details…" className="py-20" />;
  }

  if (orderState.error || !order) {
    return (
      <div className="space-y-4">
        <ErrorState message={orderState.error ?? 'Order not found'} onRetry={orderState.reload} />
        <Link href="/dashboard/user/orders" className={buttonClasses('outline', 'sm')}>
          <ArrowLeft className="size-4" /> Back to orders
        </Link>
      </div>
    );
  }

  const isBuyer = profile?.id === refId(order.buyer);
  const myReview = myReviewsState.data?.items.find((review) => review.orderId === order.id);
  const canPay =
    isBuyer &&
    order.status === 'PENDING' &&
    order.paymentStatus !== 'PAID' &&
    order.paymentStatus !== 'REFUNDED';
  const canCancel =
    isBuyer && order.status === 'PENDING' && order.paymentStatus !== 'PAID';
  const canConfirmDelivery = isBuyer && order.status === 'SHIPPED';

  const updateOrderStatus = async (status: string, note: string, successMessage: string) => {
    setActing(true);
    try {
      await apiFetch(`/api/v1/orders/${order.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status, note }),
      });
      success(successMessage);
      setCancelOpen(false);
      reloadAll();
    } catch (err) {
      toastError(errorMessage(err));
    } finally {
      setActing(false);
    }
  };

  const initiatePayment = async () => {
    if (!gatewayState.selected) return;
    setPaying(true);
    setPayError(null);
    try {
      const res = await apiFetch<{
        success: true;
        data: { payment: Payment; checkoutUrl: string; sessionId: string };
      }>('/api/v1/payments/initiate', {
        method: 'POST',
        body: JSON.stringify({ orderId: order.id, provider: gatewayState.selected }),
      });
      if (res.data.checkoutUrl) {
        window.location.assign(res.data.checkoutUrl);
        return;
      }
      toastError('Payment gateway did not return a checkout link.');
    } catch (err) {
      setPayError(errorMessage(err));
      paymentsState.reload();
    } finally {
      setPaying(false);
    }
  };

  const submitReview = async (event: FormEvent) => {
    event.preventDefault();
    if (comment.trim().length < 2) {
      toastError('Please write a short review comment (at least 2 characters).');
      return;
    }
    setReviewSubmitting(true);
    try {
      await apiFetch('/api/v1/reviews', {
        method: 'POST',
        body: JSON.stringify({
          orderId: order.id,
          listingId: order.items[0]?.listingId,
          rating,
          comment: comment.trim(),
        }),
      });
      success('Thanks for your review!');
      setComment('');
      setRating(5);
      myReviewsState.reload();
    } catch (err) {
      toastError(errorMessage(err));
    } finally {
      setReviewSubmitting(false);
    }
  };

  const viewReceipt = async (paymentId: string) => {
    setReceiptOpen(true);
    setReceiptLoading(true);
    setReceipt(null);
    try {
      const res = await apiFetch<{ success: true; data: { receipt: Receipt } }>(
        `/api/v1/payments/${paymentId}/receipt`,
      );
      setReceipt(res.data.receipt);
    } catch (err) {
      toastError(errorMessage(err));
      setReceiptOpen(false);
    } finally {
      setReceiptLoading(false);
    }
  };

  const history = order.statusHistory ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link
            href={isBuyer ? '/dashboard/user/orders' : '/dashboard'}
            className="inline-flex items-center gap-1 text-xs font-semibold text-brand-700 hover:underline"
          >
            <ArrowLeft className="size-3.5" /> Back to orders
          </Link>
          <h1 className="mt-2 flex flex-wrap items-center gap-2 text-2xl font-extrabold tracking-tight text-brand-950">
            Order {order.orderNumber}
            <StatusBadge status={order.status} />
            <StatusBadge status={order.paymentStatus} />
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Placed {formatDateTime(order.createdAt)} · Seller: {refName(order.seller)} · Buyer:{' '}
            {refName(order.buyer)}
          </p>
        </div>
        {canCancel ? (
          <Button variant="outline" size="sm" onClick={() => setCancelOpen(true)} loading={acting}>
            <XCircle className="size-4" /> Cancel order
          </Button>
        ) : null}
        {canConfirmDelivery ? (
          <Button
            size="sm"
            loading={acting}
            onClick={() =>
              void updateOrderStatus(
                'DELIVERED',
                'Delivery confirmed by buyer',
                'Delivery confirmed — enjoy your purchase!',
              )
            }
          >
            <CheckCircle2 className="size-4" /> Confirm delivery
          </Button>
        ) : null}
      </div>

      {notice ? (
        <Alert tone={notice.tone}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span>{notice.message}</span>
            {verifyError && sessionId ? (
              <Button
                size="sm"
                variant="outline"
                loading={verifying}
                onClick={() => {
                  verifyAttempted.current = true;
                  void verifyStripe(sessionId);
                }}
              >
                Retry verification
              </Button>
            ) : null}
          </div>
        </Alert>
      ) : null}

      {verifying ? (
        <Alert tone="info">Verifying your payment with Stripe, please wait…</Alert>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-[1fr_340px] lg:items-start">
        <div className="space-y-6">
          {/* Items */}
          <Card className="overflow-hidden">
            <div className="border-b border-brand-100 px-5 py-4">
              <h2 className="text-base font-bold text-brand-950">Items ({order.items.length})</h2>
            </div>
            <ul className="divide-y divide-brand-50">
              {order.items.map((item, index) => (
                <li key={`${item.listingId}-${index}`} className="flex items-center gap-4 p-4">
                  <Link
                    href={`/listings/${item.listingId}`}
                    className="block size-16 shrink-0 overflow-hidden rounded-xl bg-brand-50"
                  >
                    {item.image ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={item.image} alt={item.title} className="size-full object-cover" />
                    ) : null}
                  </Link>
                  <div className="min-w-0 flex-1">
                    <Link
                      href={`/listings/${item.listingId}`}
                      className="line-clamp-2 text-sm font-bold text-brand-950 hover:text-brand-700"
                    >
                      {item.title}
                    </Link>
                    <p className="mt-1 text-xs text-slate-500">
                      {formatBdt(item.unitPrice)} × {item.quantity}
                    </p>
                  </div>
                  <span className="shrink-0 text-sm font-bold text-brand-900">
                    {formatBdt(item.lineTotal)}
                  </span>
                </li>
              ))}
            </ul>
          </Card>

          {/* Payment */}
          <Card className="overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-brand-100 px-5 py-4">
              <h2 className="flex items-center gap-2 text-base font-bold text-brand-950">
                <CreditCard className="size-4.5 text-brand-600" /> Payment
              </h2>
              <StatusBadge status={order.paymentStatus} />
            </div>
            <div className="space-y-4 p-5">
              {canPay ? (
                <div className="rounded-xl border border-brand-100 bg-brand-50/50 p-4">
                  <p className="text-sm font-bold text-brand-950">
                    {order.paymentStatus === 'PENDING'
                      ? 'Complete your payment'
                      : 'Retry payment'}
                  </p>
                  <p className="mt-1 text-xs leading-5 text-slate-600">
                    Order is reserved and awaiting payment of{' '}
                    <strong>{formatBdt(order.totalAmount)}</strong>. Choose a gateway to continue.
                  </p>
                  <div className="mt-3 grid gap-2 sm:grid-cols-2">
                    {(['STRIPE', 'SSLCOMMERZ'] as PaymentProvider[]).map((provider) => (
                      <label
                        key={provider}
                        className={`flex cursor-pointer items-center gap-2.5 rounded-xl border px-3 py-2.5 text-sm font-semibold transition ${
                          gatewayState.selected === provider
                            ? 'border-brand-500 bg-white text-brand-900 ring-2 ring-brand-200'
                            : 'border-brand-100 bg-white text-slate-600 hover:border-brand-300'
                        }`}
                      >
                        <input
                          type="radio"
                          name="pay-provider"
                          value={provider}
                          disabled={!gatewayState.gateways?.[provider].configured}
                          checked={gatewayState.selected === provider}
                          onChange={() => setPayProvider(provider)}
                          className="size-4 accent-brand-600"
                        />
                        {provider === 'STRIPE' ? 'Stripe (cards)' : 'SSLCommerz (local methods)'}
                        {gatewayState.gateways && !gatewayState.gateways[provider].configured && <span className="text-xs text-slate-500">Unavailable</span>}
                      </label>
                    ))}
                  </div>
                  {gatewayState.loading ? <p className="mt-3 text-sm text-slate-600">Checking payment availability…</p> :
                    !gatewayState.selected ? <Alert tone="warning" className="mt-3">
                      Online payments are currently unavailable. Your order remains saved.
                      <button type="button" className="ml-2 underline" onClick={gatewayState.reload}>Retry</button>
                    </Alert> : null}
                  {payError ? (
                    <Alert tone="error" className="mt-3">
                      {payError}
                      {/not configured|503/i.test(payError) ? (
                        <p className="mt-1 text-xs opacity-80">
                          Online gateways have not been configured on the server yet. Your order
                          stays saved and you can retry once payments are enabled.
                        </p>
                      ) : null}
                    </Alert>
                  ) : null}
                  <Button className="mt-3" loading={paying} disabled={!gatewayState.selected} onClick={() => void initiatePayment()}>
                    Pay {formatBdt(order.totalAmount)} securely
                  </Button>
                </div>
              ) : null}

              {payments.length === 0 ? (
                <p className="text-sm text-slate-500">No payment attempts recorded for this order yet.</p>
              ) : (
                <ul className="space-y-2.5">
                  {payments.map((payment) => (
                    <li
                      key={payment.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-brand-100 bg-white px-4 py-3"
                    >
                      <div className="min-w-0">
                        <p className="flex flex-wrap items-center gap-2 text-sm font-semibold text-brand-950">
                          {payment.provider === 'STRIPE' ? 'Stripe' : 'SSLCommerz'} ·{' '}
                          {formatBdt(payment.amount)}
                          <StatusBadge status={payment.status} />
                        </p>
                        <p className="mt-1 font-mono text-[11px] text-slate-500">
                          {payment.transactionId}
                        </p>
                        <p className="mt-0.5 text-[11px] text-slate-400">
                          {formatDateTime(payment.createdAt)}
                          {payment.failureReason ? ` · ${payment.failureReason}` : ''}
                        </p>
                      </div>
                      {payment.status === 'PAID' ? (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => void viewReceipt(payment.id)}
                          loading={receiptLoading && receiptOpen}
                        >
                          <ReceiptText className="size-3.5" /> Receipt
                        </Button>
                      ) : null}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </Card>

          {/* Review */}
          {isBuyer && order.status === 'DELIVERED' ? (
            <Card className="overflow-hidden">
              <div className="border-b border-brand-100 px-5 py-4">
                <h2 className="flex items-center gap-2 text-base font-bold text-brand-950">
                  <Star className="size-4.5 text-amber-500" /> Your review
                </h2>
              </div>
              <div className="p-5">
                {myReview ? (
                  <div className="rounded-xl bg-brand-50/70 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <StarRating value={myReview.rating} />
                      <StatusBadge status={myReview.status} />
                    </div>
                    <p className="mt-2.5 text-sm leading-6 text-slate-700">{myReview.comment}</p>
                    <p className="mt-2 text-xs text-slate-500">
                      Submitted {formatDateTime(myReview.createdAt)} ·{' '}
                      <Link href="/dashboard/user/reviews" className="link-green font-semibold">
                        Manage review
                      </Link>
                    </p>
                  </div>
                ) : (
                  <form onSubmit={submitReview} className="space-y-3">
                    <div>
                      <p className="text-sm font-semibold text-brand-950">How was your experience?</p>
                      <StarRating value={rating} onChange={setRating} size="lg" className="mt-1.5" />
                    </div>
                    <textarea
                      value={comment}
                      onChange={(event) => setComment(event.target.value)}
                      placeholder="Share how the item was, packaging, delivery and seller communication…"
                      rows={4}
                      minLength={2}
                      maxLength={2000}
                      required
                      className="input-base resize-y"
                    />
                    <Button type="submit" loading={reviewSubmitting}>
                      Submit review
                    </Button>
                  </form>
                )}
              </div>
            </Card>
          ) : null}
        </div>

        <div className="space-y-5 lg:sticky lg:top-28">
          <Card className="p-5">
            <h2 className="text-base font-bold text-brand-950">Summary</h2>
            <dl className="mt-4 space-y-2.5 text-sm">
              <div className="flex justify-between text-slate-600">
                <dt>Subtotal</dt>
                <dd className="font-semibold text-brand-950">{formatBdt(order.subtotal)}</dd>
              </div>
              <div className="flex justify-between text-slate-600">
                <dt>Delivery fee</dt>
                <dd className="font-semibold text-brand-950">{formatBdt(order.deliveryFee)}</dd>
              </div>
              <div className="flex justify-between border-t border-brand-100 pt-3 text-lg font-extrabold text-brand-900">
                <dt>Total</dt>
                <dd>{formatBdt(order.totalAmount)}</dd>
              </div>
            </dl>
          </Card>

          <Card className="p-5">
            <h2 className="flex items-center gap-2 text-base font-bold text-brand-950">
              <MapPin className="size-4.5 text-brand-600" /> Delivery address
            </h2>
            <div className="mt-3 space-y-1 text-sm text-slate-700">
              <p className="font-semibold text-brand-950">{order.deliveryAddress.recipient}</p>
              <p>{order.deliveryAddress.phone}</p>
              <p>{order.deliveryAddress.address}</p>
              {[order.deliveryAddress.district, order.deliveryAddress.division]
                .filter(Boolean).length > 0 ? (
                <p className="text-slate-500">
                  {[order.deliveryAddress.district, order.deliveryAddress.division]
                    .filter(Boolean)
                    .join(', ')}
                </p>
              ) : null}
            </div>
            {order.buyerMessage ? (
              <div className="mt-4 rounded-xl bg-brand-50/70 p-3 text-sm">
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Message to seller
                </p>
                <p className="mt-1 leading-6 text-slate-700">{order.buyerMessage}</p>
              </div>
            ) : null}
          </Card>

          <Card className="p-5">
            <h2 className="flex items-center gap-2 text-base font-bold text-brand-950">
              <Clock className="size-4.5 text-brand-600" /> Order timeline
            </h2>
            <ol className="mt-4 space-y-4">
              {history.map((entry, index) => (
                <li key={`${entry.status}-${index}`} className="relative flex gap-3 pl-1">
                  <span className="relative flex flex-col items-center">
                    <span
                      className={`mt-1 flex size-3.5 items-center justify-center rounded-full ${
                        index === history.length - 1 ? 'bg-brand-600' : 'bg-brand-200'
                      }`}
                    />
                    {index < history.length - 1 ? (
                      <span className="absolute top-5 h-[calc(100%+4px)] w-px bg-brand-100" />
                    ) : null}
                  </span>
                  <div className="pb-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusBadge status={entry.status} />
                      <span className="text-[11px] text-slate-400">{formatDateTime(entry.at)}</span>
                    </div>
                    {entry.note ? (
                      <p className="mt-1 text-xs leading-5 text-slate-600">{entry.note}</p>
                    ) : null}
                  </div>
                </li>
              ))}
            </ol>
          </Card>

          <Link href="/listings" className={buttonClasses('outline', 'md', 'w-full')}>
            <Truck className="size-4" /> Continue shopping
          </Link>
        </div>
      </div>

      <Modal
        open={cancelOpen}
        onClose={() => setCancelOpen(false)}
        title="Cancel this order?"
        footer={
          <>
            <Button variant="ghost" onClick={() => setCancelOpen(false)} disabled={acting}>
              Keep order
            </Button>
            <Button
              variant="danger"
              loading={acting}
              onClick={() =>
                void updateOrderStatus(
                  'CANCELLED',
                  'Cancelled by buyer',
                  'Order cancelled.',
                )
              }
            >
              Yes, cancel order
            </Button>
          </>
        }
      >
        <p className="text-sm leading-6 text-slate-600">
          Cancelling releases the reserved stock back to the seller. This cannot be undone — you
          would need to place a new order.
        </p>
      </Modal>

      <Modal
        open={receiptOpen}
        onClose={() => setReceiptOpen(false)}
        title="Payment receipt"
        maxWidth="max-w-xl"
        footer={
          <>
            <Button variant="ghost" onClick={() => setReceiptOpen(false)}>
              Close
            </Button>
            <Button variant="outline" disabled={!receipt} onClick={async () => {
              if (!receipt) return;
              try { const { downloadReceipt } = await import('@/lib/receipt-pdf'); await downloadReceipt(receipt); }
              catch { toastError('Could not generate the receipt PDF. Please try again.'); }
            }}>Download PDF</Button>
            <Button variant="outline" onClick={() => window.print()} disabled={!receipt}>
              <Printer className="size-4" /> Print
            </Button>
          </>
        }
      >
        {receiptLoading || !receipt ? (
          <LoadingBlock label="Loading receipt…" className="py-10" />
        ) : (
          <div className="space-y-4 text-sm">
            <div className="flex items-center justify-between border-b border-brand-100 pb-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Bechedaw</p>
                <p className="text-lg font-extrabold text-brand-950">Official Receipt</p>
              </div>
              <Badge tone="green">Paid</Badge>
            </div>
            <dl className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <dt className="text-slate-400">Receipt no.</dt>
                <dd className="mt-0.5 break-all font-mono text-slate-700">{receipt.receiptNumber}</dd>
              </div>
              <div>
                <dt className="text-slate-400">Transaction ID</dt>
                <dd className="mt-0.5 break-all font-mono text-slate-700">{receipt.transactionId}</dd>
              </div>
              <div>
                <dt className="text-slate-400">Provider</dt>
                <dd className="mt-0.5 font-semibold text-slate-800">{receipt.provider}</dd>
              </div>
              <div>
                <dt className="text-slate-400">Paid at</dt>
                <dd className="mt-0.5 font-semibold text-slate-800">{formatDateTime(receipt.paidAt)}</dd>
              </div>
              <div>
                <dt className="text-slate-400">Order</dt>
                <dd className="mt-0.5 font-semibold text-slate-800">{receipt.order.orderNumber}</dd>
              </div>
              <div>
                <dt className="text-slate-400">Buyer</dt>
                <dd className="mt-0.5 font-semibold text-slate-800">{refName(receipt.buyer)}</dd>
              </div>
            </dl>
            <div className="rounded-xl border border-brand-100">
              <ul className="divide-y divide-brand-50">
                {receipt.order.items.map((item, index) => (
                  <li key={index} className="flex justify-between gap-3 px-3 py-2 text-xs">
                    <span className="text-slate-700">
                      {item.title} × {item.quantity}
                    </span>
                    <span className="font-semibold text-brand-900">{formatBdt(item.lineTotal)}</span>
                  </li>
                ))}
              </ul>
              <dl className="space-y-1 border-t border-brand-100 px-3 py-2.5 text-xs">
                <div className="flex justify-between text-slate-600">
                  <dt>Subtotal</dt>
                  <dd>{formatBdt(receipt.order.subtotal)}</dd>
                </div>
                <div className="flex justify-between text-slate-600">
                  <dt>Delivery</dt>
                  <dd>{formatBdt(receipt.order.deliveryFee)}</dd>
                </div>
                <div className="flex justify-between pt-1 text-sm font-extrabold text-brand-900">
                  <dt>Total paid</dt>
                  <dd>{receipt.amountFormatted} ({formatBdt(receipt.amount)})</dd>
                </div>
              </dl>
            </div>
            <p className="text-[11px] text-slate-400">
              This receipt was generated electronically by Bechedaw and is valid without a
              signature.
            </p>
          </div>
        )}
      </Modal>
    </div>
  );
}

export function OrderDetailView() {
  return (
    <AuthGuard>
      <OrderDetailContent />
    </AuthGuard>
  );
}
