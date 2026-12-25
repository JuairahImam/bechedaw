'use client';

import {
  ArrowRight,
  BarChart3,
  CircleDollarSign,
  Clock,
  FolderTree,
  Package,
  RefreshCw,
  ShieldCheck,
  Star,
  Store,
  Tags,
  TrendingUp,
  Users,
} from 'lucide-react';
import Link from 'next/link';

import { buttonClasses } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ErrorState, LoadingBlock } from '@/components/ui/feedback';
import { formatBdt, monthLabel } from '@/lib/format';
import { useApiData } from '@/lib/hooks';
import type { AdminAnalytics } from '@/lib/types';

export function AdminOverviewView() {
  const state = useApiData<AdminAnalytics>('/api/v1/admin/analytics');

  if (state.loading) return <LoadingBlock label="Loading platform analytics…" className="py-20" />;
  if (state.error || !state.data) {
    return <ErrorState message={state.error ?? 'Could not load admin analytics'} onRetry={state.reload} />;
  }

  const data = state.data;
  const orderTrends = data.orders.monthlyTrends ?? [];
  const maxRevenue = Math.max(1, ...orderTrends.map((point) => point.revenue ?? 0));
  const appTrends = data.sellerApplications.approvalTrends ?? [];
  const maxApps = Math.max(1, ...appTrends.map((point) => point.submitted ?? 0));

  const stats = [
    {
      label: 'Total users',
      value: data.users.total,
      sub: `${data.users.buyers} buyers · ${data.users.sellers} sellers · ${data.users.admins} admins`,
      icon: <Users className="size-5" />,
      tone: 'bg-sky-100 text-sky-700',
      href: '/dashboard/admin/users',
    },
    {
      label: 'Seller applications',
      value: data.sellerApplications.pending,
      sub: `${data.sellerApplications.pending} pending review`,
      icon: <Store className="size-5" />,
      tone: 'bg-amber-100 text-amber-700',
      href: '/dashboard/admin/applications',
    },
    {
      label: 'Total listings',
      value: data.listings.total,
      sub: `${data.listings.active} live · ${data.listings.pending} pending`,
      icon: <Tags className="size-5" />,
      tone: 'bg-brand-100 text-brand-700',
      href: '/dashboard/admin/listings',
    },
    {
      label: 'Total orders',
      value: data.orders.total,
      sub: `${data.orders.byStatus.PENDING ?? 0} pending · ${data.orders.byStatus.DELIVERED ?? 0} delivered`,
      icon: <Package className="size-5" />,
      tone: 'bg-violet-100 text-violet-700',
      href: '/dashboard/admin/orders',
    },
    {
      label: 'Total revenue (paid)',
      value: formatBdt(data.revenue.totalRevenue),
      sub: `${data.revenue.paidTransactions} paid transaction(s)`,
      icon: <CircleDollarSign className="size-5" />,
      tone: 'bg-emerald-100 text-emerald-700',
      href: '/dashboard/admin/transactions',
    },
    {
      label: 'Refunded amount',
      value: formatBdt(data.revenue.refundedAmount),
      sub: `${data.users.banned} banned account(s)`,
      icon: <RefreshCw className="size-5" />,
      tone: 'bg-rose-100 text-rose-600',
      href: '/dashboard/admin/transactions',
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-widest text-brand-600">Administration</p>
          <h1 className="mt-1 inline-flex items-center gap-2 text-2xl font-extrabold tracking-tight text-brand-950">
            <ShieldCheck className="size-6 text-brand-600" /> Admin Overview
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Monitor users, sellers, listings, orders and payments across Bechedaw.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/dashboard/admin/applications" className={buttonClasses('primary', 'md')}>
            Review applications
            {data.sellerApplications.pending > 0 ? (
              <span className="rounded-full bg-white/25 px-2 py-0.5 text-[11px] font-bold">
                {data.sellerApplications.pending}
              </span>
            ) : null}
          </Link>
          <Link href="/dashboard/admin/listings" className={buttonClasses('outline', 'md')}>
            Moderate listings
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-3">
        {stats.map((item) => (
          <Link key={item.label} href={item.href} className="surface block p-4 transition hover:border-brand-300 hover:shadow-lift sm:p-5">
            <div className={`mb-3 flex size-10 items-center justify-center rounded-xl ${item.tone}`}>
              {item.icon}
            </div>
            <p className="text-2xl font-extrabold text-brand-950">{item.value}</p>
            <p className="mt-0.5 text-xs font-semibold text-slate-600">{item.label}</p>
            <p className="mt-0.5 text-[11px] text-slate-400">{item.sub}</p>
          </Link>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.15fr_0.85fr]">
        <Card className="p-5">
          <h2 className="flex items-center gap-2 text-base font-bold text-brand-950">
            <TrendingUp className="size-4.5 text-brand-600" /> Orders &amp; revenue (last 6 months)
          </h2>
          {orderTrends.length === 0 ? (
            <p className="mt-4 text-sm text-slate-500">No order activity recorded in this period yet.</p>
          ) : (
            <div className="mt-6 flex h-48 items-end gap-3">
              {orderTrends.map((point) => {
                const revenue = point.revenue ?? 0;
                return (
                  <div key={`${point.year}-${point.month}`} className="flex flex-1 flex-col items-center gap-1.5">
                    <span className="text-[10px] font-semibold text-brand-700">{formatBdt(revenue)}</span>
                    <div className="flex w-full flex-1 items-end">
                      <div
                        className="w-full rounded-t-lg bg-gradient-to-t from-brand-700 to-brand-300"
                        style={{ height: `${Math.max(6, Math.round((revenue / maxRevenue) * 100))}%` }}
                        title={`${point.orders ?? 0} order(s) · ${formatBdt(revenue)}`}
                      />
                    </div>
                    <span className="text-[10px] font-medium text-slate-500">
                      {monthLabel(point.year, point.month)}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </Card>

        <Card className="p-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-base font-bold text-brand-950">
              <BarChart3 className="size-4.5 text-brand-600" /> Seller applications
            </h2>
            <Link href="/dashboard/admin/applications" className="link-green inline-flex items-center gap-1 text-xs font-semibold">
              Manage <ArrowRight className="size-3.5" />
            </Link>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-2 text-center text-xs">
            <div className="rounded-xl bg-amber-50 p-3">
              <p className="text-xl font-extrabold text-amber-800">{data.sellerApplications.pending}</p>
              <p className="mt-0.5 font-semibold text-amber-700">Pending</p>
            </div>
            <div className="rounded-xl bg-brand-50 p-3">
              <p className="text-xl font-extrabold text-brand-800">{data.sellerApplications.approved}</p>
              <p className="mt-0.5 font-semibold text-brand-700">Approved</p>
            </div>
            <div className="rounded-xl bg-rose-50 p-3">
              <p className="text-xl font-extrabold text-rose-700">{data.sellerApplications.rejected}</p>
              <p className="mt-0.5 font-semibold text-rose-600">Rejected</p>
            </div>
            <div className="rounded-xl bg-slate-100 p-3">
              <p className="text-xl font-extrabold text-slate-700">{data.sellerApplications.suspended}</p>
              <p className="mt-0.5 font-semibold text-slate-600">Suspended</p>
            </div>
          </div>
          {appTrends.length > 0 ? (
            <div className="mt-5">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Applications submitted (6 months)
              </p>
              <div className="mt-3 flex h-24 items-end gap-2">
                {appTrends.map((point) => (
                  <div key={`${point.year}-${point.month}`} className="flex flex-1 flex-col items-center gap-1">
                    <div className="flex w-full flex-1 items-end">
                      <div
                        className="w-full rounded-t-md bg-gradient-to-t from-emerald-600 to-emerald-300"
                        style={{
                          height: `${Math.max(6, Math.round(((point.submitted ?? 0) / maxApps) * 100))}%`,
                        }}
                      />
                    </div>
                    <span className="text-[10px] text-slate-500">{monthLabel(point.year, point.month)}</span>
                  </div>
                ))}
              </div>
            </div>
          ) : null}
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="p-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-base font-bold text-brand-950">
              <FolderTree className="size-4.5 text-brand-600" /> Popular categories
            </h2>
            <Link href="/dashboard/admin/categories" className="link-green inline-flex items-center gap-1 text-xs font-semibold">
              Manage <ArrowRight className="size-3.5" />
            </Link>
          </div>
          {(data.listings.popularCategories ?? []).length === 0 ? (
            <p className="mt-4 text-sm text-slate-500">No approved listings yet.</p>
          ) : (
            <ul className="mt-4 space-y-2.5">
              {data.listings.popularCategories.map((category, index) => (
                <li key={category.categoryId || category.name} className="flex items-center justify-between gap-3 text-sm">
                  <span className="flex min-w-0 items-center gap-2 text-slate-700">
                    <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-brand-100 text-[11px] font-bold text-brand-700">
                      {index + 1}
                    </span>
                    <span className="truncate font-semibold text-brand-950">{category.name}</span>
                  </span>
                  <span className="shrink-0 rounded-full bg-brand-50 px-2.5 py-0.5 text-xs font-bold text-brand-700">
                    {category.listingCount} listing{category.listingCount === 1 ? '' : 's'}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card className="p-5">
          <h2 className="flex items-center gap-2 text-base font-bold text-brand-950">
            <Star className="size-4.5 text-amber-500" /> Top sellers by revenue
          </h2>
          {(data.revenue.topSellers ?? []).length === 0 ? (
            <p className="mt-4 text-sm text-slate-500">No paid seller orders yet.</p>
          ) : (
            <ul className="mt-4 space-y-2.5">
              {data.revenue.topSellers.map((seller, index) => (
                <li key={seller.sellerId || index} className="flex items-center justify-between gap-3 text-sm">
                  <span className="flex min-w-0 items-center gap-2">
                    <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-brand-100 text-xs font-bold text-brand-800">
                      {index + 1}
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate font-semibold text-brand-950">
                        {seller.businessName || seller.name || 'Seller'}
                      </span>
                      <span className="block text-[11px] text-slate-400">{seller.orders} paid order(s)</span>
                    </span>
                  </span>
                  <span className="shrink-0 text-sm font-extrabold text-brand-800">
                    {formatBdt(seller.revenue)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <Card className="p-5">
        <h2 className="text-base font-bold text-brand-950">Monthly listings</h2>
        {data.listings.monthlyListings.length ? (
          <div className="mt-4 space-y-3">
            {data.listings.monthlyListings.map(point => (
              <div key={`${point.year}-${point.month}`} className="flex items-center gap-3 text-xs">
                <span className="w-20 shrink-0">{monthLabel(point.year, point.month)}</span>
                <div className="h-3 flex-1 rounded bg-brand-50">
                  <div className="h-3 rounded bg-brand-600" style={{ width: `${100 * (point.count ?? 0) / Math.max(1, ...data.listings.monthlyListings.map(p => p.count ?? 0))}%` }} />
                </div>
                <span>{point.count ?? 0}</span>
              </div>
            ))}
          </div>
        ) : <p className="mt-3 text-sm text-slate-500">No listing activity yet.</p>}
      </Card>

      <Card className="p-5">
        <h2 className="flex items-center gap-2 text-base font-bold text-brand-950">
          <Clock className="size-4.5 text-brand-600" /> Listing moderation snapshot
        </h2>
        <div className="mt-4 grid grid-cols-2 gap-3 text-center text-xs sm:grid-cols-5">
          {[
            ['Approved', data.listings.active, 'text-brand-800 bg-brand-50'],
            ['Pending', data.listings.pending, 'text-amber-800 bg-amber-50'],
            ['Rejected', data.listings.rejected, 'text-rose-700 bg-rose-50'],
            ['Archived', data.listings.archived, 'text-slate-700 bg-slate-100'],
            ['Featured', data.listings.featured, 'text-violet-700 bg-violet-50'],
          ].map(([label, count, classes]) => (
            <div key={String(label)} className={`rounded-xl p-3 ${classes}`}>
              <p className="text-xl font-extrabold">{count}</p>
              <p className="mt-0.5 font-semibold">{label}</p>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
