'use client';

import { ArrowRight, Minus, Plus, ShoppingBag, Trash2 } from 'lucide-react';
import Link from 'next/link';

import { useAuth } from '@/components/providers/auth-provider';
import { useCart } from '@/components/providers/cart-provider';
import { buttonClasses } from '@/components/ui/button';
import { EmptyState, LoadingBlock } from '@/components/ui/feedback';
import { formatBdt } from '@/lib/format';

export function CartView() {
  const { items, ready, subtotal, updateQuantity, removeItem, clearCart } = useCart();
  const { status } = useAuth();

  if (!ready) return <LoadingBlock label="Loading your cart…" className="py-24" />;

  return (
    <div className="page-wrap py-10">
      <div className="mb-7 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-widest text-brand-600">Your bag</p>
          <h1 className="mt-1 inline-flex items-center gap-2 text-3xl font-extrabold tracking-tight text-brand-950">
            <ShoppingBag className="size-7 text-brand-600" /> Shopping Cart
          </h1>
          <p className="mt-1.5 text-sm text-slate-600">
            {items.length} item{items.length === 1 ? '' : 's'} in your cart
          </p>
        </div>
        {items.length > 0 ? (
          <button
            type="button"
            onClick={clearCart}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-rose-600 hover:underline"
          >
            <Trash2 className="size-4" /> Clear cart
          </button>
        ) : null}
      </div>

      {items.length === 0 ? (
        <EmptyState
          icon={<ShoppingBag className="size-6" />}
          title="Your cart is empty"
          description="Looks like you haven't added anything yet. Explore fresh listings from verified sellers."
          action={
            <Link href="/listings" className={buttonClasses('primary', 'md')}>
              Start browsing <ArrowRight className="size-4" />
            </Link>
          }
        />
      ) : (
        <div className="grid gap-6 lg:grid-cols-[1fr_340px] lg:items-start">
          <div className="space-y-3">
            {items.map((item) => (
              <div key={item.listingId} className="surface flex flex-col gap-4 p-4 sm:flex-row sm:items-center">
                <Link
                  href={`/listings/${item.listingId}`}
                  className="block h-24 w-full shrink-0 overflow-hidden rounded-xl bg-brand-50 sm:w-28"
                >
                  {item.image ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={item.image} alt={item.title} className="size-full object-cover" />
                  ) : (
                    <div className="flex size-full items-center justify-center text-[11px] font-semibold text-brand-400">
                      No image
                    </div>
                  )}
                </Link>

                <div className="min-w-0 flex-1">
                  <Link
                    href={`/listings/${item.listingId}`}
                    className="line-clamp-2 text-sm font-bold text-brand-950 hover:text-brand-700"
                  >
                    {item.title}
                  </Link>
                  <p className="mt-1 text-xs text-slate-500">
                    {item.sellerName ? `Sold by ${item.sellerName}` : 'Verified seller'}
                    {item.location ? ` · ${item.location}` : ''}
                  </p>
                  <p className="mt-2 text-sm font-extrabold text-brand-800">{formatBdt(item.price)}</p>
                </div>

                <div className="flex items-center justify-between gap-4 sm:flex-col sm:items-end">
                  <div className="inline-flex items-center rounded-xl border border-brand-200 bg-white">
                    <button
                      type="button"
                      onClick={() => updateQuantity(item.listingId, item.quantity - 1)}
                      disabled={item.quantity <= 1}
                      className="inline-flex size-9 items-center justify-center text-brand-800 transition hover:bg-brand-50 disabled:opacity-40"
                      aria-label={`Decrease quantity of ${item.title}`}
                    >
                      <Minus className="size-3.5" />
                    </button>
                    <span className="w-8 text-center text-sm font-bold text-brand-950">{item.quantity}</span>
                    <button
                      type="button"
                      onClick={() => updateQuantity(item.listingId, item.quantity + 1)}
                      disabled={Boolean(item.stockQuantity && item.quantity >= item.stockQuantity)}
                      className="inline-flex size-9 items-center justify-center text-brand-800 transition hover:bg-brand-50 disabled:opacity-40"
                      aria-label={`Increase quantity of ${item.title}`}
                    >
                      <Plus className="size-3.5" />
                    </button>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-sm font-bold text-brand-950">
                      {formatBdt(item.price * item.quantity)}
                    </span>
                    <button
                      type="button"
                      onClick={() => removeItem(item.listingId)}
                      className="rounded-lg p-1.5 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600"
                      aria-label={`Remove ${item.title} from cart`}
                    >
                      <Trash2 className="size-4" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>

          <aside className="surface h-fit p-5 lg:sticky lg:top-28">
            <h2 className="text-base font-bold text-brand-950">Order summary</h2>
            <dl className="mt-4 space-y-2.5 text-sm">
              <div className="flex justify-between text-slate-600">
                <dt>Subtotal</dt>
                <dd className="font-semibold text-brand-950">{formatBdt(subtotal)}</dd>
              </div>
              <div className="flex justify-between text-slate-600">
                <dt>Delivery</dt>
                <dd className="text-xs text-slate-500">৳60 Dhaka · ৳120 elsewhere</dd>
              </div>
              <div className="flex justify-between border-t border-brand-100 pt-3 text-base font-extrabold text-brand-900">
                <dt>Estimated total</dt>
                <dd>{formatBdt(subtotal)} + delivery</dd>
              </div>
            </dl>
            <p className="mt-3 text-xs leading-5 text-slate-500">
              Final delivery fee is calculated from your delivery division at checkout.
            </p>
            <Link
              href={status === 'authenticated' ? '/checkout' : '/sign-in?next=%2Fcheckout'}
              className={buttonClasses('primary', 'lg', 'mt-5 w-full')}
            >
              {status === 'authenticated' ? 'Proceed to checkout' : 'Sign in to checkout'}
              <ArrowRight className="size-4" />
            </Link>
            <Link href="/listings" className={buttonClasses('ghost', 'sm', 'mt-2 w-full')}>
              Continue shopping
            </Link>
          </aside>
        </div>
      )}
    </div>
  );
}
