'use client';

import {
  ArrowRight,
  Heart,
  Package,
  ShieldCheck,
  Sparkles,
  Star,
  Store,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import Link from 'next/link';

import { useAuth } from '@/components/providers/auth-provider';
import { Avatar } from '@/components/ui/avatar';
import { buttonClasses } from '@/components/ui/button';
import { Badge, Card, StatusBadge } from '@/components/ui/card';
import { EmptyState, ErrorState, LoadingBlock } from '@/components/ui/feedback';
import { monthLabel } from '@/lib/format';
import { formatBdt, formatDate, refName } from '@/lib/format';
import { useApiData } from '@/lib/hooks';
import type { UserAnalytics } from '@/lib/types';

export function DashboardOverview() {
  const { profile } = useAuth();
  const analyticsState = useApiData<UserAnalytics>('/api/v1/analytics/user');

  if (!profile) return null;

  const analytics = analyticsState.data;
  const isAdmin = profile.role === 'ADMIN';
  const isApprovedSeller = profile.role === 'SELLER' && profile.sellerStatus === 'APPROVED';
  const monthly = analytics?.monthlySpending ?? [];
  const maxMonthly = Math.max(1, ...monthly.map((point) => point.amount ?? 0));

  const stats = [
    {
      label: 'Total orders',
      value: analytics?.totalOrders ?? 0,
      icon: <Package className="size-5" />,
      tone: 'bg-brand-100 text-brand-700',
    },
    {
      label: 'Total spent (paid)',
      value: formatBdt(analytics?.totalSpent ?? 0),
      icon: <Wallet className="size-5" />,
      tone: 'bg-emerald-100 text-emerald-700',
    },
    {
      label: 'Wishlist items',
      value: analytics?.wishlistCount ?? 0,
      icon: <Heart className="size-5" />,
      tone: 'bg-rose-100 text-rose-600',
    },
    {
      label: 'Reviews written',
      value: analytics?.reviewCount ?? 0,
      icon: <Star className="size-5" />,
      tone: 'bg-amber-100 text-amber-700',
    },
  ];

  return (
    <div className="space-y-6">
      <section className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-brand-800 via-brand-700 to-emerald-700 p-6 text-white shadow-lift sm:p-7">
        <div className="pointer-events-none absolute -right-10 -top-10 size-48 rounded-full bg-white/10 blur-2xl" />
        <div className="relative flex flex-wrap items-center gap-4">
          <Avatar name={profile.name} email={profile.email} src={profile.profileImage} size="lg" className="ring-2 ring-white/50" />
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold uppercase tracking-widest text-brand-200">Dashboard</p>
            <h1 className="mt-1 truncate text-2xl font-extrabold tracking-tight">
              Welcome back, {profile.name || profile.email.split('@')[0]}!
            </h1>
            <p className="mt-1 text-sm text-brand-50/90">
              {isAdmin
                ? 'Oversee users, sellers, listings, orders and payments from the admin panel.'
                : isApprovedSeller
                  ? 'Manage your store, listings and orders from the seller hub.'
                  : 'Track your orders, wishlist and reviews — or start selling today.'}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {isAdmin ? (
              <Link href="/dashboard/admin" className={buttonClasses('secondary', 'md')}>
                <ShieldCheck className="size-4" /> Admin panel
              </Link>
            ) : isApprovedSeller ? (
              <Link href="/dashboard/seller" className={buttonClasses('secondary', 'md')}>
                <Store className="size-4" /> Seller hub
              </Link>
            ) : (
              <Link href="/dashboard/seller/apply" className={buttonClasses('secondary', 'md')}>
                <Store className="size-4" /> Become a seller
              </Link>
            )}
          </div>
        </div>
      </section>

      <section className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {stats.map((item) => (
          <Card key={item.label} className="p-4 sm:p-5">
            <div className={`mb-3 flex size-10 items-center justify-center rounded-xl ${item.tone}`}>
              {item.icon}
            </div>
            <p className="text-2xl font-extrabold text-brand-950">{item.value}</p>
            <p className="mt-0.5 text-xs font-medium text-slate-500">{item.label}</p>
          </Card>
        ))}
      </section>

      <div className="grid gap-6 lg:grid-cols-[1.2fr_0.8fr]">
        <Card className="overflow-hidden">
          <div className="flex items-center justify-between border-b border-brand-100 px-5 py-4">
            <h2 className="flex items-center gap-2 text-base font-bold text-brand-950">
              <TrendingUp className="size-4.5 text-brand-600" /> Recent orders
            </h2>
            <Link href="/dashboard/user/orders" className="link-green text-xs font-semibold">
              View all
            </Link>
          </div>
          {analyticsState.error ? (
            <div className="p-5">
              <ErrorState message={analyticsState.error} onRetry={analyticsState.reload} />
            </div>
          ) : analyticsState.loading ? (
            <LoadingBlock label="Loading your activity…" />
          ) : (analytics?.recentOrders.length ?? 0) === 0 ? (
            <div className="p-5">
              <EmptyState
                icon={<Package className="size-6" />}
                title="No orders yet"
                description="Your recent orders will appear here after checkout."
                action={
                  <Link href="/listings" className={buttonClasses('primary', 'sm')}>
                    Start shopping
                  </Link>
                }
              />
            </div>
          ) : (
            <ul className="divide-y divide-brand-50">
              {(analytics?.recentOrders ?? []).map((order) => (
                <li key={order.id}>
                  <Link
                    href={`/dashboard/user/orders/${order.id}`}
                    className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 transition hover:bg-brand-50/50"
                  >
                    <div className="min-w-0">
                      <p className="font-mono text-sm font-bold text-brand-900">{order.orderNumber}</p>
                      <p className="text-xs text-slate-500">{formatDate(order.createdAt)}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <StatusBadge status={order.status} />
                      <StatusBadge status={order.paymentStatus} />
                      <span className="text-sm font-extrabold text-brand-800">
                        {formatBdt(order.totalAmount)}
                      </span>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <div className="space-y-6">
          <Card className="p-5">
            <h2 className="flex items-center gap-2 text-base font-bold text-brand-950">
              <TrendingUp className="size-4.5 text-brand-600" /> Spending (last 6 months)
            </h2>
            {monthly.length === 0 ? (
              <p className="mt-4 text-sm text-slate-500">No paid orders in this period yet.</p>
            ) : (
              <div className="mt-5 flex h-36 items-end gap-3">
                {monthly.map((point) => (
                  <div key={`${point.year}-${point.month}`} className="flex flex-1 flex-col items-center gap-1.5">
                    <span className="text-[10px] font-semibold text-brand-700">
                      {formatBdt(point.amount ?? 0)}
                    </span>
                    <div className="flex w-full flex-1 items-end">
                      <div
                        className="w-full rounded-t-lg bg-gradient-to-t from-brand-600 to-brand-300"
                        style={{
                          height: `${Math.max(6, Math.round(((point.amount ?? 0) / maxMonthly) * 100))}%`,
                        }}
                      />
                    </div>
                    <span className="text-[10px] font-medium text-slate-500">
                      {monthLabel(point.year, point.month)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card className="p-5">
            <h2 className="mb-3 flex items-center gap-2 text-base font-bold text-brand-950">
              <Sparkles className="size-4.5 text-brand-600" /> Quick actions
            </h2>
            <div className="grid grid-cols-2 gap-2">
              <Link href="/listings" className={buttonClasses('subtle', 'sm')}>
                Browse listings
              </Link>
              <Link href="/wishlist" className={buttonClasses('subtle', 'sm')}>
                My wishlist
              </Link>
              <Link href="/assistant" className={buttonClasses('subtle', 'sm')}>
                Ask AI assistant
              </Link>
              <Link href="/dashboard/profile" className={buttonClasses('subtle', 'sm')}>
                Edit profile
              </Link>
            </div>
          </Card>
        </div>
      </div>

      <Card className="overflow-hidden">
        <div className="flex items-center justify-between border-b border-brand-100 px-5 py-4">
          <h2 className="flex items-center gap-2 text-base font-bold text-brand-950">
            <Star className="size-4.5 text-amber-500" /> Recent reviews
          </h2>
          <Link href="/dashboard/user/reviews" className="link-green inline-flex items-center gap-1 text-xs font-semibold">
            Manage reviews <ArrowRight className="size-3.5" />
          </Link>
        </div>
        {(analytics?.recentReviews.length ?? 0) === 0 ? (
          <p className="px-5 py-6 text-sm text-slate-500">
            You haven&apos;t reviewed any delivered orders yet.
          </p>
        ) : (
          <ul className="divide-y divide-brand-50">
            {(analytics?.recentReviews ?? []).map((review) => (
              <li key={review.id} className="px-5 py-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-semibold text-brand-950">
                    {refName(review.listing, 'Listing')}
                  </p>
                  <Badge tone="amber">{review.rating}/5 ★</Badge>
                </div>
                <p className="mt-1.5 text-sm text-slate-600">{review.comment}</p>
                <p className="mt-1 text-xs text-slate-400">{formatDate(review.createdAt)}</p>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
