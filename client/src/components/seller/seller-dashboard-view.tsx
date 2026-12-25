'use client';

import {
  ArrowRight,
  BarChart3,
  ClipboardList,
  Eye,
  Package,
  PlusCircle,
  Star,
  Tags,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import Link from 'next/link';

import { AuthGuard } from '@/components/auth-guard';
import { buttonClasses } from '@/components/ui/button';
import { Card, StatusBadge } from '@/components/ui/card';
import { ErrorState, LoadingBlock } from '@/components/ui/feedback';
import { formatBdt, formatDate, monthLabel, refName } from '@/lib/format';
import { useApiData } from '@/lib/hooks';
import type { SellerAnalytics } from '@/lib/types';

function SellerDashboardContent() {
  const state = useApiData<SellerAnalytics>('/api/v1/analytics/seller');

  if (state.loading) return <LoadingBlock label="Loading seller analytics…" className="py-20" />;
  if (state.error || !state.data) {
    return <ErrorState message={state.error ?? 'Could not load analytics'} onRetry={state.reload} />;
  }

  const data = state.data;
  const trends = data.monthlyTrends ?? [];
  const maxRevenue = Math.max(1, ...trends.map((point) => point.revenue ?? point.amount ?? 0));

  const stats = [
    {
      label: 'Total revenue (paid)',
      value: formatBdt(data.revenue.totalRevenue),
      sub: `${data.revenue.paidOrders} paid order(s)`,
      icon: <Wallet className="size-5" />,
      tone: 'bg-emerald-100 text-emerald-700',
    },
    {
      label: 'Orders received',
      value: data.orders.total,
      sub: `${data.orders.pendingShipments} awaiting shipment`,
      icon: <Package className="size-5" />,
      tone: 'bg-brand-100 text-brand-700',
    },
    {
      label: 'Active listings',
      value: data.listings.active,
      sub: `${data.listings.pending} pending · ${data.listings.sold} sold`,
      icon: <Tags className="size-5" />,
      tone: 'bg-lime-100 text-lime-700',
    },
    {
      label: 'Listing views',
      value: data.listings.totalViews,
      sub: `${data.rating.averageRating.toFixed(1)}★ from ${data.rating.totalReviews} review(s)`,
      icon: <Eye className="size-5" />,
      tone: 'bg-sky-100 text-sky-700',
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-widest text-brand-600">Seller hub</p>
          <h1 className="mt-1 inline-flex items-center gap-2 text-2xl font-extrabold tracking-tight text-brand-950">
            <BarChart3 className="size-6 text-brand-600" /> Seller analytics
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Track your listings, sales and revenue at a glance.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/dashboard/seller/listings/new" className={buttonClasses('primary', 'md')}>
            <PlusCircle className="size-4" /> New listing
          </Link>
          <Link href="/dashboard/seller/sales" className={buttonClasses('outline', 'md')}>
            <ClipboardList className="size-4" /> Sales orders
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {stats.map((item) => (
          <Card key={item.label} className="p-4 sm:p-5">
            <div className={`mb-3 flex size-10 items-center justify-center rounded-xl ${item.tone}`}>
              {item.icon}
            </div>
            <p className="text-2xl font-extrabold text-brand-950">{item.value}</p>
            <p className="mt-0.5 text-xs font-semibold text-slate-600">{item.label}</p>
            <p className="mt-0.5 text-[11px] text-slate-400">{item.sub}</p>
          </Card>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.1fr_0.9fr]">
        <Card className="p-5">
          <h2 className="flex items-center gap-2 text-base font-bold text-brand-950">
            <TrendingUp className="size-4.5 text-brand-600" /> Monthly revenue (last 6 months)
          </h2>
          {trends.length === 0 ? (
            <p className="mt-4 text-sm text-slate-500">
              No paid orders in the last six months yet. Your revenue trend will appear here.
            </p>
          ) : (
            <div className="mt-6 flex h-44 items-end gap-3">
              {trends.map((point) => {
                const revenue = point.revenue ?? point.amount ?? 0;
                return (
                  <div key={`${point.year}-${point.month}`} className="flex flex-1 flex-col items-center gap-1.5">
                    <span className="text-[10px] font-semibold text-brand-700">{formatBdt(revenue)}</span>
                    <div className="flex w-full flex-1 items-end">
                      <div
                        className="w-full rounded-t-lg bg-gradient-to-t from-brand-700 to-brand-300"
                        style={{ height: `${Math.max(6, Math.round((revenue / maxRevenue) * 100))}%` }}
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
          <h2 className="text-base font-bold text-brand-950">Listing status breakdown</h2>
          <dl className="mt-4 space-y-2.5 text-sm">
            {[
              ['Approved & live', data.listings.active],
              ['Pending moderation', data.listings.pending],
              ['Rejected', data.listings.rejected],
              ['Archived', data.listings.archived],
              ['Sold units', data.listings.sold],
            ].map(([label, count]) => (
              <div key={String(label)} className="flex items-center justify-between border-b border-brand-50 pb-2 last:border-0">
                <dt className="text-slate-600">{label}</dt>
                <dd className="font-bold text-brand-950">{count}</dd>
              </div>
            ))}
          </dl>
          <div className="mt-5 flex flex-wrap gap-2">
            <Link href="/dashboard/seller/listings" className={buttonClasses('subtle', 'sm')}>
              Manage listings
            </Link>
            <Link href="/dashboard/seller/listings/new" className={buttonClasses('subtle', 'sm')}>
              Add listing
            </Link>
          </div>
        </Card>
      </div>

      <Card className="overflow-hidden">
        <div className="flex items-center justify-between border-b border-brand-100 px-5 py-4">
          <h2 className="text-base font-bold text-brand-950">Recent sales</h2>
          <Link href="/dashboard/seller/sales" className="link-green inline-flex items-center gap-1 text-xs font-semibold">
            View all orders <ArrowRight className="size-3.5" />
          </Link>
        </div>
        {data.recentOrders.length === 0 ? (
          <p className="px-5 py-6 text-sm text-slate-500">
            No orders yet. Once a buyer checks out your listing, the order will appear here.
          </p>
        ) : (
          <ul className="divide-y divide-brand-50">
            {data.recentOrders.map((order) => (
              <li key={order.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5">
                <div className="min-w-0">
                  <p className="font-mono text-sm font-bold text-brand-900">{order.orderNumber}</p>
                  <p className="text-xs text-slate-500">
                    Buyer: {refName(order.buyer)} · {formatDate(order.createdAt)}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge status={order.status} />
                  <StatusBadge status={order.paymentStatus} />
                  <span className="text-sm font-extrabold text-brand-800">
                    {formatBdt(order.totalAmount)}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>

      {data.rating.totalReviews > 0 ? (
        <div className="flex items-center gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-5 py-4 text-sm text-amber-900">
          <Star className="size-5 fill-amber-400 text-amber-400" />
          <span>
            <strong>{data.rating.averageRating.toFixed(1)} / 5</strong> average rating from{' '}
            {data.rating.totalReviews} customer review(s). Keep it up!
          </span>
        </div>
      ) : null}
    </div>
  );
}

export function SellerDashboardView() {
  return (
    <AuthGuard requireApprovedSeller>
      <SellerDashboardContent />
    </AuthGuard>
  );
}
