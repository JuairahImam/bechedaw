'use client';

import { ClipboardList, Package, XCircle } from 'lucide-react';
import { useState } from 'react';

import { AuthGuard } from '@/components/auth-guard';
import { useToast } from '@/components/providers/toast-provider';
import { Button } from '@/components/ui/button';
import { Card, StatusBadge } from '@/components/ui/card';
import { EmptyState, ErrorState, LoadingBlock } from '@/components/ui/feedback';
import { Select, Textarea } from '@/components/ui/form';
import { Modal } from '@/components/ui/modal';
import { Pagination } from '@/components/ui/pagination';
import { apiFetch } from '@/lib/api';
import {
  errorMessage,
  formatBdt,
  formatDateTime,
  refName,
  sellerNextStatuses,
  totalPagesOf,
} from '@/lib/format';
import { useApiData } from '@/lib/hooks';
import type { Order, OrderStatus, Pagination as PaginationMeta } from '@/lib/types';

const ACTION_LABELS: Partial<Record<OrderStatus, string>> = {
  PROCESSING: 'Start processing',
  SHIPPED: 'Mark as shipped',
  DELIVERED: 'Mark as delivered',
  REJECTED: 'Reject order',
  CANCELLED: 'Cancel order',
};

const STATUS_FILTERS = [
  'PENDING',
  'CONFIRMED',
  'PROCESSING',
  'SHIPPED',
  'DELIVERED',
  'CANCELLED',
  'REJECTED',
] as const;

function SellerSalesContent() {
  const { success, error: toastError } = useToast();
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [rejecting, setRejecting] = useState<Order | null>(null);
  const [rejectNote, setRejectNote] = useState('');

  const query = new URLSearchParams({ page: String(page), limit: '10' });
  if (status) query.set('status', status);
  const state = useApiData<{ items: Order[]; pagination: PaginationMeta }>(
    `/api/v1/orders/sales?${query.toString()}`,
  );

  const transition = async (order: Order, next: OrderStatus, note?: string) => {
    setBusyId(order.id);
    try {
      await apiFetch(`/api/v1/orders/${order.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: next, ...(note ? { note } : {}) }),
      });
      success(`Order ${order.orderNumber} marked as ${next.toLowerCase()}.`);
      setRejecting(null);
      setRejectNote('');
      state.reload();
    } catch (err) {
      toastError(errorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  const orders = state.data?.items ?? [];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="inline-flex items-center gap-2 text-2xl font-extrabold tracking-tight text-brand-950">
            <ClipboardList className="size-6 text-brand-600" /> Sales Orders
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            {state.data?.pagination.total ?? 0} order(s) · move paid orders through processing, shipping and delivery.
          </p>
        </div>
        <div className="w-44">
          <label htmlFor="sales-status" className="sr-only">
            Filter sales by status
          </label>
          <Select
            id="sales-status"
            value={status}
            onChange={(event) => {
              setStatus(event.target.value);
              setPage(1);
            }}
            className="h-9 py-1.5 text-xs"
          >
            <option value="">All statuses</option>
            {STATUS_FILTERS.map((value) => (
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
        <LoadingBlock label="Loading sales orders…" />
      ) : orders.length === 0 ? (
        <EmptyState
          icon={<Package className="size-6" />}
          title="No sales orders yet"
          description="When a buyer orders one of your listings, it will show up here for you to fulfil."
        />
      ) : (
        <>
          <div className="space-y-4">
            {orders.map((order) => {
              const nextStatuses = sellerNextStatuses[order.status] ?? [];
              const busy = busyId === order.id;
              return (
                <Card key={order.id} className="overflow-hidden">
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-brand-100 bg-brand-50/40 px-5 py-3.5">
                    <div>
                      <p className="font-mono text-sm font-bold text-brand-950">{order.orderNumber}</p>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {formatDateTime(order.createdAt)} · Buyer: {refName(order.buyer)}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusBadge status={order.status} />
                      <StatusBadge status={order.paymentStatus} />
                      <span className="text-base font-extrabold text-brand-800">
                        {formatBdt(order.totalAmount)}
                      </span>
                    </div>
                  </div>

                  <div className="grid gap-5 p-5 lg:grid-cols-[1.2fr_0.8fr]">
                    <div>
                      <ul className="divide-y divide-brand-50 rounded-xl border border-brand-100">
                        {order.items.map((item, index) => (
                          <li key={`${item.listingId}-${index}`} className="flex items-center gap-3 px-3 py-2.5">
                            <span className="block size-12 shrink-0 overflow-hidden rounded-lg bg-brand-50">
                              {item.image ? (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img src={item.image} alt={item.title} className="size-full object-cover" />
                              ) : null}
                            </span>
                            <span className="min-w-0 flex-1">
                              <span className="line-clamp-1 block text-sm font-semibold text-brand-950">
                                {item.title}
                              </span>
                              <span className="text-xs text-slate-500">
                                {formatBdt(item.unitPrice)} × {item.quantity}
                              </span>
                            </span>
                            <span className="text-sm font-bold text-brand-900">
                              {formatBdt(item.lineTotal)}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <div className="space-y-3 text-sm">
                      <div className="rounded-xl bg-brand-50/60 p-3">
                        <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
                          Deliver to
                        </p>
                        <p className="mt-1 font-semibold text-brand-950">
                          {order.deliveryAddress.recipient}
                        </p>
                        <p className="text-xs text-slate-600">{order.deliveryAddress.phone}</p>
                        <p className="mt-0.5 text-xs leading-5 text-slate-600">
                          {order.deliveryAddress.address}
                          {[order.deliveryAddress.district, order.deliveryAddress.division]
                            .filter(Boolean).length
                            ? `, ${[order.deliveryAddress.district, order.deliveryAddress.division]
                                .filter(Boolean)
                                .join(', ')}`
                            : ''}
                        </p>
                      </div>
                      {order.buyerMessage ? (
                        <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs leading-5 text-amber-900">
                          <strong>Buyer note:</strong> {order.buyerMessage}
                        </div>
                      ) : null}
                      {nextStatuses.length > 0 ? (
                        <div className="flex flex-wrap gap-2">
                          {nextStatuses.map((next) => (
                            <Button
                              key={next}
                              size="sm"
                              variant={next === 'REJECTED' || next === 'CANCELLED' ? 'danger' : 'primary'}
                              loading={busy && rejecting?.id !== order.id}
                              disabled={busy}
                              onClick={() => {
                                if (next === 'REJECTED' || next === 'CANCELLED') {
                                  setRejecting(order);
                                  setRejectNote('');
                                } else {
                                  void transition(order, next);
                                }
                              }}
                            >
                              {next === 'REJECTED' || next === 'CANCELLED' ? (
                                <XCircle className="size-3.5" />
                              ) : null}
                              {ACTION_LABELS[next] ?? next.replaceAll('_', ' ')}
                            </Button>
                          ))}
                        </div>
                      ) : (
                        <p className="text-xs text-slate-400">
                          No further seller actions for this order status.
                        </p>
                      )}
                    </div>
                  </div>
                </Card>
              );
            })}
          </div>
          <Pagination
            page={page}
            totalPages={totalPagesOf(state.data?.pagination)}
            onChange={setPage}
          />
        </>
      )}

      <Modal
        open={Boolean(rejecting)}
        onClose={() => setRejecting(null)}
        title={rejecting ? `Reject order ${rejecting.orderNumber}?` : 'Reject order'}
        footer={
          <>
            <Button variant="ghost" onClick={() => setRejecting(null)} disabled={busyId !== null}>
              Keep order
            </Button>
            <Button
              variant="danger"
              loading={busyId === rejecting?.id}
              onClick={() => {
                if (rejecting) void transition(rejecting, 'REJECTED', rejectNote.trim() || undefined);
              }}
            >
              Reject order
            </Button>
          </>
        }
      >
        <p className="text-sm leading-6 text-slate-600">
          Rejecting cancels this order and restores item stock. Add an optional note to let the buyer
          know why (for example, the item is no longer available).
        </p>
        <Textarea
          value={rejectNote}
          onChange={(event) => setRejectNote(event.target.value)}
          placeholder="Reason for rejection (optional)"
          rows={3}
          maxLength={500}
          className="mt-3"
        />
      </Modal>
    </div>
  );
}

export function SellerSalesView() {
  return (
    <AuthGuard requireApprovedSeller>
      <SellerSalesContent />
    </AuthGuard>
  );
}
