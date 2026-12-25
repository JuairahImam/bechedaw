'use client';

import { Package, ShoppingBag } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';

import { StatusBadge } from '@/components/ui/card';
import { EmptyState, ErrorState, LoadingBlock } from '@/components/ui/feedback';
import { Select } from '@/components/ui/form';
import { Pagination } from '@/components/ui/pagination';
import { formatBdt, formatDate, refName, totalPagesOf } from '@/lib/format';
import { useApiData } from '@/lib/hooks';
import type { Order, Pagination as PaginationMeta } from '@/lib/types';

export const ORDER_STATUSES = [
  'PENDING',
  'CONFIRMED',
  'PROCESSING',
  'SHIPPED',
  'DELIVERED',
  'CANCELLED',
  'REJECTED',
] as const;

export function OrderList({
  endpoint,
  detailBasePath,
  emptyTitle = 'No orders yet',
  emptyDescription = 'When you place an order it will show up here.',
  emptyAction,
  partyLabel = 'Seller',
}: {
  endpoint: string;
  detailBasePath: string;
  emptyTitle?: string;
  emptyDescription?: string;
  emptyAction?: React.ReactNode;
  partyLabel?: 'Seller' | 'Buyer';
}) {
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const query = new URLSearchParams({ page: String(page), limit: '10' });
  if (status) query.set('status', status);

  const state = useApiData<{ items: Order[]; pagination: PaginationMeta }>(
    `${endpoint}?${query.toString()}`,
  );

  const orders = state.data?.items ?? [];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="inline-flex items-center gap-2 text-2xl font-extrabold tracking-tight text-brand-950">
            <Package className="size-6 text-brand-600" /> Orders
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            {state.loading ? 'Loading orders…' : `${state.data?.pagination.total ?? 0} order(s)`}
          </p>
        </div>
        <div className="w-44">
          <label htmlFor="order-status-filter" className="sr-only">
            Filter by status
          </label>
          <Select
            id="order-status-filter"
            value={status}
            onChange={(event) => {
              setStatus(event.target.value);
              setPage(1);
            }}
            className="h-9 py-1.5 text-xs"
          >
            <option value="">All statuses</option>
            {ORDER_STATUSES.map((value) => (
              <option key={value} value={value}>
                {value.charAt(0) + value.slice(1).toLowerCase()}
              </option>
            ))}
          </Select>
        </div>
      </div>

      {state.error ? (
        <ErrorState message={state.error} onRetry={state.reload} />
      ) : state.loading ? (
        <LoadingBlock label="Loading orders…" />
      ) : orders.length === 0 ? (
        <EmptyState
          icon={<ShoppingBag className="size-6" />}
          title={emptyTitle}
          description={emptyDescription}
          action={emptyAction}
        />
      ) : (
        <div className="space-y-3">
          {orders.map((order) => {
            const firstItem = order.items[0];
            return (
              <Link
                key={order.id}
                href={`${detailBasePath}/${order.id}`}
                className="surface block p-4 transition hover:border-brand-300 hover:shadow-lift sm:p-5"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-mono text-sm font-bold text-brand-900">{order.orderNumber}</p>
                    <p className="mt-1 text-xs text-slate-500">
                      Placed {formatDate(order.createdAt)} · {partyLabel}:{' '}
                      {partyLabel === 'Seller' ? refName(order.seller) : refName(order.buyer)}
                    </p>
                    <p className="mt-2 line-clamp-1 text-sm font-medium text-brand-950">
                      {firstItem?.title ?? 'Order items'}
                      {order.items.length > 1 ? ` +${order.items.length - 1} more` : ''}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {order.items.reduce((sum, item) => sum + item.quantity, 0)} item(s)
                    </p>
                  </div>
                  <div className="flex flex-col items-end gap-2">
                    <span className="text-lg font-extrabold text-brand-800">
                      {formatBdt(order.totalAmount)}
                    </span>
                    <div className="flex flex-wrap justify-end gap-1.5">
                      <StatusBadge status={order.status} />
                      <StatusBadge status={order.paymentStatus} />
                    </div>
                  </div>
                </div>
              </Link>
            );
          })}
          <Pagination
            page={page}
            totalPages={totalPagesOf(state.data?.pagination)}
            onChange={setPage}
            className="pt-3"
          />
        </div>
      )}
    </div>
  );
}
