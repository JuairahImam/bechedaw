'use client';

import { CreditCard, Lock, MapPin, ShieldCheck, ShoppingBag, Smartphone } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';

import { AuthGuard } from '@/components/auth-guard';
import { useAuth } from '@/components/providers/auth-provider';
import { useCart } from '@/components/providers/cart-provider';
import { useToast } from '@/components/providers/toast-provider';
import { Button, buttonClasses } from '@/components/ui/button';
import { Alert, EmptyState } from '@/components/ui/feedback';
import { Field, Input, Select, Textarea } from '@/components/ui/form';
import { apiFetch } from '@/lib/api';
import { cn } from '@/lib/cn';
import { usePaymentGateways } from '@/lib/payment-gateways';
import { DIVISIONS, errorMessage, formatBdt } from '@/lib/format';
import type { Order, PaymentProvider } from '@/lib/types';

function CheckoutContent() {
  const router = useRouter();
  const { profile } = useAuth();
  const { items, ready, removeItem } = useCart();
  const [selectedSeller, setSelectedSeller] = useState('');
  const groups = new Map<string, typeof items>();
  for (const item of items) {
    const key = item.sellerId || item.listingId;
    groups.set(key, [...(groups.get(key) ?? []), item]);
  }
  const activeSeller = groups.has(selectedSeller) ? selectedSeller : (groups.keys().next().value ?? '');
  const orderItems = groups.get(activeSeller) ?? [];
  const subtotal = orderItems.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const { error: toastError } = useToast();

  const [recipient, setRecipient] = useState(profile?.name ?? '');
  const [phone, setPhone] = useState(profile?.phone ?? '');
  const [address, setAddress] = useState(profile?.address ?? '');
  const [division, setDivision] = useState('');
  const [district, setDistrict] = useState('');
  const [buyerMessage, setBuyerMessage] = useState('');
  const [provider, setProvider] = useState<PaymentProvider>('STRIPE');
  const gatewayState = usePaymentGateways(provider);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!ready) {
    return <div className="page-wrap py-20 text-center text-sm text-brand-700">Loading checkout…</div>;
  }

  if (items.length === 0 && !submitting) {
    return (
      <div className="page-wrap py-12">
        <EmptyState
          icon={<ShoppingBag className="size-6" />}
          title="Nothing to check out yet"
          description="Add a few items to your cart before proceeding to checkout."
          action={
            <Link href="/listings" className={buttonClasses('primary', 'md')}>
              Browse listings
            </Link>
          }
        />
      </div>
    );
  }

  const deliveryFee = division.toLowerCase() === 'dhaka' ? 6000 : 12000;
  const estimatedTotal = subtotal + deliveryFee;

  const submitOrder = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    if (!orderItems.length || submitting) return;
    if (!gatewayState.selected) { setError('Online payment is currently unavailable. Please try again later.'); return; }

    if (recipient.trim().length < 2) {
      setError('Please enter the recipient’s full name.');
      return;
    }
    if (phone.trim().length < 6) {
      setError('Please enter a valid phone number.');
      return;
    }
    if (address.trim().length < 5) {
      setError('Please enter a complete delivery address.');
      return;
    }

    setSubmitting(true);
    try {
      const orderRes = await apiFetch<{ success: true; data: { order: Order } }>('/api/v1/orders', {
        method: 'POST',
        body: JSON.stringify({
          items: orderItems.map((item) => ({ listingId: item.listingId, quantity: item.quantity })),
          deliveryAddress: {
            recipient: recipient.trim(),
            phone: phone.trim(),
            address: address.trim(),
            ...(division ? { division } : {}),
            ...(district.trim() ? { district: district.trim() } : {}),
          },
          ...(buyerMessage.trim() ? { buyerMessage: buyerMessage.trim() } : {}),
        }),
      });
      const order = orderRes.data.order;
      orderItems.forEach((item) => removeItem(item.listingId));

      try {
        const paymentRes = await apiFetch<{
          success: true;
          data: { payment: unknown; checkoutUrl: string; sessionId: string };
        }>('/api/v1/payments/initiate', {
          method: 'POST',
          body: JSON.stringify({ orderId: order.id, provider: gatewayState.selected }),
        });
        if (paymentRes.data.checkoutUrl) {
          window.location.assign(paymentRes.data.checkoutUrl);
          return;
        }
        router.push(`/dashboard/user/orders/${order.id}`);
      } catch (paymentError) {
        toastError(
          `Order ${order.orderNumber} was placed, but online payment could not start: ${errorMessage(paymentError)}`,
        );
        router.push(`/dashboard/user/orders/${order.id}?payment=init_failed`);
      }
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="page-wrap py-10">
      <div className="mb-7">
        <p className="text-xs font-bold uppercase tracking-widest text-brand-600">Secure checkout</p>
        <h1 className="mt-1 text-3xl font-extrabold tracking-tight text-brand-950">Complete your order</h1>
        <p className="mt-1.5 text-sm text-slate-600">
          Delivery details and payment in one step. Orders are protected by Bechedaw buyer support.
        </p>
      </div>

      {error ? (
        <Alert tone="error" className="mb-5">
          {error}
        </Alert>
      ) : null}

      <form onSubmit={submitOrder} className="grid gap-6 lg:grid-cols-[1fr_360px] lg:items-start">
        <div className="space-y-6">
          {groups.size > 1 ? (
            <section className="surface space-y-3 p-5 sm:p-6">
              <h2 className="font-bold text-brand-950">Choose a seller to check out</h2>
              <p className="text-sm text-slate-600">Each seller’s items are placed and paid for separately. Remaining items stay in your cart.</p>
              <Field label="Seller order" htmlFor="checkout-seller">
                <Select id="checkout-seller" value={activeSeller} onChange={(event) => setSelectedSeller(event.target.value)}>
                  {[...groups.entries()].map(([key, group]) => (
                    <option key={key} value={key}>{group[0].sellerName || 'Seller'} · {group.length} item(s)</option>
                  ))}
                </Select>
              </Field>
            </section>
          ) : null}
          <section className="surface p-5 sm:p-6">
            <h2 className="flex items-center gap-2 text-base font-bold text-brand-950">
              <MapPin className="size-4.5 text-brand-600" /> Delivery address
            </h2>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <Field label="Recipient name" htmlFor="checkout-recipient" required>
                <Input
                  id="checkout-recipient"
                  value={recipient}
                  onChange={(event) => setRecipient(event.target.value)}
                  placeholder="Full name"
                  required
                />
              </Field>
              <Field label="Phone number" htmlFor="checkout-phone" required>
                <Input
                  id="checkout-phone"
                  type="tel"
                  value={phone}
                  onChange={(event) => setPhone(event.target.value)}
                  placeholder="+8801XXXXXXXXX"
                  required
                />
              </Field>
              <Field label="Full address" htmlFor="checkout-address" required className="sm:col-span-2">
                <Textarea
                  id="checkout-address"
                  value={address}
                  onChange={(event) => setAddress(event.target.value)}
                  placeholder="House / road / block, area"
                  required
                  rows={3}
                />
              </Field>
              <Field label="Division" htmlFor="checkout-division">
                <Select
                  id="checkout-division"
                  value={division}
                  onChange={(event) => setDivision(event.target.value)}
                >
                  <option value="">Select division</option>
                  {DIVISIONS.map((name) => (
                    <option key={name} value={name}>
                      {name}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="District" htmlFor="checkout-district">
                <Input
                  id="checkout-district"
                  value={district}
                  onChange={(event) => setDistrict(event.target.value)}
                  placeholder="e.g. Dhaka, Gazipur"
                />
              </Field>
              <Field
                label="Message for the seller (optional)"
                htmlFor="checkout-message"
                className="sm:col-span-2"
              >
                <Textarea
                  id="checkout-message"
                  value={buyerMessage}
                  onChange={(event) => setBuyerMessage(event.target.value)}
                  placeholder="Delivery instructions or a note about your order"
                  rows={2}
                  maxLength={500}
                />
              </Field>
            </div>
          </section>

          <section className="surface p-5 sm:p-6">
            <h2 className="flex items-center gap-2 text-base font-bold text-brand-950">
              <CreditCard className="size-4.5 text-brand-600" /> Payment method
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Choose an available payment gateway.
            </p>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <button
                type="button"
                disabled={!gatewayState.gateways?.STRIPE.configured}
                onClick={() => setProvider('STRIPE')}
                className={cn(
                  'flex items-start gap-3 rounded-2xl border p-4 text-left transition disabled:cursor-not-allowed disabled:opacity-50',
                  gatewayState.selected === 'STRIPE'
                    ? 'border-brand-500 bg-brand-50 ring-2 ring-brand-200'
                    : 'border-brand-100 bg-white hover:border-brand-300',
                )}
              >
                <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-brand-100 text-brand-700">
                  <CreditCard className="size-5" />
                </span>
                <span>
                  <span className="flex items-center gap-1.5 text-sm font-bold text-brand-950">
                    Stripe <span className="rounded bg-brand-100 px-1.5 py-0.5 text-[10px] font-bold text-brand-700">International</span>
                  </span>
                  <span className="mt-1 block text-xs leading-5 text-slate-600">
                    Pay by debit or credit card via Stripe&apos;s secure checkout.
                  </span>
                </span>
              </button>
              <button
                type="button"
                disabled={!gatewayState.gateways?.SSLCOMMERZ.configured}
                onClick={() => setProvider('SSLCOMMERZ')}
                className={cn(
                  'flex items-start gap-3 rounded-2xl border p-4 text-left transition disabled:cursor-not-allowed disabled:opacity-50',
                  gatewayState.selected === 'SSLCOMMERZ'
                    ? 'border-brand-500 bg-brand-50 ring-2 ring-brand-200'
                    : 'border-brand-100 bg-white hover:border-brand-300',
                )}
              >
                <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-brand-100 text-brand-700">
                  <Smartphone className="size-5" />
                </span>
                <span>
                  <span className="flex items-center gap-1.5 text-sm font-bold text-brand-950">
                    SSLCommerz <span className="rounded bg-brand-100 px-1.5 py-0.5 text-[10px] font-bold text-brand-700">Local</span>
                  </span>
                  <span className="mt-1 block text-xs leading-5 text-slate-600">
                    Cards, bKash, Nagad and bank transfers for Bangladesh buyers.
                  </span>
                </span>
              </button>
            </div>
            {gatewayState.loading ? <p className="mt-3 text-sm text-slate-600">Checking payment availability…</p> :
              !gatewayState.selected ? <Alert tone="warning" className="mt-3">
                {gatewayState.error ? 'Could not check payment availability.' : 'Online payments are currently unavailable.'}
                {' '}Please try again later.
                <button type="button" className="ml-2 underline" onClick={gatewayState.reload}>Retry</button>
              </Alert> : null}
          </section>
        </div>

        <aside className="surface p-5 lg:sticky lg:top-28">
          <h2 className="text-base font-bold text-brand-950">Order summary</h2>
          <ul className="mt-4 space-y-3 border-b border-brand-100 pb-4">
            {orderItems.map((item) => (
              <li key={item.listingId} className="flex items-start justify-between gap-3 text-sm">
                <span className="min-w-0 flex-1">
                  <span className="line-clamp-2 font-semibold text-brand-950">{item.title}</span>
                  <span className="mt-0.5 block text-xs text-slate-500">Qty {item.quantity}</span>
                </span>
                <span className="shrink-0 font-semibold text-brand-900">
                  {formatBdt(item.price * item.quantity)}
                </span>
              </li>
            ))}
          </ul>
          <dl className="mt-4 space-y-2 text-sm">
            <div className="flex justify-between text-slate-600">
              <dt>Subtotal</dt>
              <dd className="font-semibold text-brand-950">{formatBdt(subtotal)}</dd>
            </div>
            <div className="flex justify-between text-slate-600">
              <dt>Delivery {division ? `(${division})` : '(estimate)'}</dt>
              <dd className="font-semibold text-brand-950">{formatBdt(deliveryFee)}</dd>
            </div>
            <div className="flex justify-between border-t border-brand-100 pt-3 text-lg font-extrabold text-brand-900">
              <dt>Total</dt>
              <dd>{formatBdt(estimatedTotal)}</dd>
            </div>
          </dl>

          <Button type="submit" size="lg" loading={submitting} disabled={!gatewayState.selected} className="mt-5 w-full">
            <Lock className="size-4" />
            {submitting ? 'Placing order…' : `Pay ${formatBdt(estimatedTotal)}`}
          </Button>
          <p className="mt-3 flex items-center justify-center gap-1.5 text-[11px] text-slate-500">
            <ShieldCheck className="size-3.5 text-brand-600" /> You&apos;ll be redirected to the secure gateway
          </p>
        </aside>
      </form>
    </div>
  );
}

export function CheckoutView() {
  return (
    <AuthGuard>
      <CheckoutContent />
    </AuthGuard>
  );
}
