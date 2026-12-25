'use client';

import {
  ArrowRight,
  ClipboardList,
  MapPin,
  RefreshCw,
  Search,
} from 'lucide-react';
import { useState, type FormEvent } from 'react';

import { useToast } from '@/components/providers/toast-provider';
import { Button } from '@/components/ui/button';
import { Card, StatusBadge } from '@/components/ui/card';
import { EmptyState, ErrorState, LoadingBlock } from '@/components/ui/feedback';
import { Input, Select, Textarea } from '@/components/ui/form';
import { Modal } from '@/components/ui/modal';
import { Pagination } from '@/components/ui/pagination';
import { apiFetch } from '@/lib/api';
import {
  adminNextStatuses,
  errorMessage,
  formatBdt,
  formatDateTime,
  refName,
  totalPagesOf,
} from '@/lib/format';
import { useApiData } from '@/lib/hooks';
import type { Order, OrderStatus, Pagination as PaginationMeta } from '@/lib/types';

const ORDER_STATUSES = [
  'PENDING',
  'CONFIRMED',
  'PROCESSING',
  'SHIPPED',
  'DELIVERED',
  'CANCELLED',
  'REJECTED',
] as const;

const PAYMENT_STATUSES = ['PENDING', 'PAID', 'FAILED', 'REFUNDED', 'CANCELLED'] as const;

const STATUS_ACTION_LABELS: Partial<Record<OrderStatus, string>> = {
  CONFIRMED: 'Confirm',
  PROCESSING: 'Process',
  SHIPPED: 'Ship',
  DELIVERED: 'Deliver',
  CANCELLED: 'Cancel',
  REJECTED: 'Reject',
};

type OrderModal =
  | { kind: 'status'; order: Order; next: OrderStatus }
  | { kind: 'refund'; order: Order };

export function AdminOrdersView() {
  const { success, error: toastError } = useToast();
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [paymentStatus, setPaymentStatus] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [page, setPage] = useState(1);

  const query = new URLSearchParams({ page: String(page), limit: '10' });
  if (search) query.set('search', search);
  if (status) query.set('status', status);
  if (paymentStatus) query.set('paymentStatus', paymentStatus);
  if (from) query.set('from', new Date(`${from}T00:00:00.000Z`).toISOString());
  if (to) query.set('to', new Date(`${to}T23:59:59.999Z`).toISOString());

  const state = useApiData<{ items: Order[]; pagination: PaginationMeta }>(
    `/api/v1/admin/orders?${query.toString()}`,
  );

  const [modal, setModal] = useState<OrderModal | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  const orders = state.data?.items ?? [];

  const submitSearch = (event: FormEvent) => {
    event.preventDefault();
    setSearch(searchInput.trim());
    setPage(1);
  };

  const openModal = (next: OrderModal) => {
    setModal(next);
    setNote('');
  };

  const submitModal = async () => {
    if (!modal) return;
    setBusy(true);
    try {
      if (modal.kind === 'status') {
        await apiFetch(`/api/v1/admin/orders/${modal.order.id}/status`, {
          method: 'PATCH',
          body: JSON.stringify({
            status: modal.next,
            ...(note.trim() ? { note: note.trim() } : {}),
          }),
        });
        success(`Order ${modal.order.orderNumber} marked as ${modal.next.toLowerCase()}.`);
      } else {
        await apiFetch(`/api/v1/admin/orders/${modal.order.id}/refund`, {
          method: 'PATCH',
          body: JSON.stringify(note.trim() ? { note: note.trim() } : {}),
        });
        success(`Order ${modal.order.orderNumber} refunded and cancelled.`);
      }
      setModal(null);
      setNote('');
      state.reload();
    } catch (err) {
      toastError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <p className="text-xs font-bold uppercase tracking-widest text-brand-600">Administration</p>
        <h1 className="mt-1 inline-flex items-center gap-2 text-2xl font-extrabold tracking-tight text-brand-950">
          <ClipboardList className="size-6 text-brand-600" /> Orders
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Oversee every order on Bechedaw, override statuses when needed and process refunds.
        </p>
      </div>

      <Card className="p-4">
        <form onSubmit={submitSearch} className="grid gap-3 sm:grid-cols-[1fr_auto_auto_auto]">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
            <Input
              value={searchInput}
              onChange={(event) => setSearchInput(event.target.value)}
              placeholder="Order no, buyer or seller…"
              className="pl-9"
              aria-label="Search orders"
            />
          </div>
          <Select
            value={status}
            onChange={(event) => {
              setStatus(event.target.value);
              setPage(1);
            }}
            aria-label="Filter by order status"
            className="sm:w-40"
          >
            <option value="">Any status</option>
            {ORDER_STATUSES.map((value) => (
              <option key={value} value={value}>
                {value.charAt(0) + value.slice(1).toLowerCase()}
              </option>
            ))}
          </Select>
          <Select
            value={paymentStatus}
            onChange={(event) => {
              setPaymentStatus(event.target.value);
              setPage(1);
            }}
            aria-label="Filter by payment status"
            className="sm:w-40"
          >
            <option value="">Any payment</option>
            {PAYMENT_STATUSES.map((value) => (
              <option key={value} value={value}>
                {value.charAt(0) + value.slice(1).toLowerCase()}
              </option>
            ))}
          </Select>
          <Button type="submit" variant="outline">
            Search
          </Button>
          <div className="grid gap-3 sm:col-span-full sm:grid-cols-2">
            <label className="text-xs font-semibold text-brand-900">From date
              <Input type="date" value={from} max={to || undefined} onChange={(event) => { setFrom(event.target.value); setPage(1); }} />
            </label>
            <label className="text-xs font-semibold text-brand-900">To date
              <Input type="date" value={to} min={from || undefined} onChange={(event) => { setTo(event.target.value); setPage(1); }} />
            </label>
          </div>
        </form>
      </Card>

      {state.error ? (
        <ErrorState message={state.error} onRetry={state.reload} />
      ) : state.loading ? (
        <LoadingBlock label="Loading orders…" />
      ) : orders.length === 0 ? (
        <EmptyState
          icon={<ClipboardList className="size-6" />}
          title="No orders match these filters"
          description="Try a different status, payment status or clear the search."
        />
      ) : (
        <>
          <div className="space-y-4">
            {orders.map((order) => {
              const nextStatuses = adminNextStatuses[order.status] ?? [];
              return (
                <Card key={order.id} className="overflow-hidden">
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-brand-100 bg-brand-50/40 px-5 py-3.5">
                    <div className="min-w-0">
                      <p className="font-mono text-sm font-bold text-brand-950">{order.orderNumber}</p>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {formatDateTime(order.createdAt)} · Buyer: {refName(order.buyer)} · Seller:{' '}
                        {refName(order.seller)}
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
                            <span className="block size-11 shrink-0 overflow-hidden rounded-lg bg-brand-50">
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
                      <dl className="mt-3 flex flex-wrap gap-x-6 gap-y-1 text-xs text-slate-500">
                        <div className="flex gap-1.5">
                          <dt>Subtotal:</dt>
                          <dd className="font-semibold text-brand-900">{formatBdt(order.subtotal)}</dd>
                        </div>
                        <div className="flex gap-1.5">
                          <dt>Delivery:</dt>
                          <dd className="font-semibold text-brand-900">{formatBdt(order.deliveryFee)}</dd>
                        </div>
                        <div className="flex gap-1.5">
                          <dt>Order ID:</dt>
                          <dd className="font-mono text-[11px] text-slate-500">{order.id}</dd>
                        </div>
                      </dl>
                    </div>

                    <div className="space-y-3 text-sm">
                      <div className="rounded-xl bg-brand-50/60 p-3">
                        <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-400">
                          <MapPin className="size-3.5" /> Delivery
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

                      <div className="flex flex-wrap gap-2">
                        {nextStatuses.map((next) => (
                          <Button
                            key={next}
                            size="sm"
                            variant={next === 'CANCELLED' || next === 'REJECTED' ? 'danger' : 'primary'}
                            onClick={() => openModal({ kind: 'status', order, next })}
                          >
                            {STATUS_ACTION_LABELS[next] ?? next}
                          </Button>
                        ))}
                        {order.paymentStatus === 'PAID' ? (
                          <Button
                            size="sm"
                            variant="outline"
                            className="border-violet-300 text-violet-700 hover:border-violet-400 hover:bg-violet-50"
                            onClick={() => openModal({ kind: 'refund', order })}
                          >
                            <RefreshCw className="size-3.5" /> Refund order
                          </Button>
                        ) : null}
                      </div>
                      {nextStatuses.length === 0 && order.paymentStatus !== 'PAID' ? (
                        <p className="text-xs text-slate-400">No admin actions available for this order.</p>
                      ) : null}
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
        open={Boolean(modal)}
        onClose={() => {
          if (!busy) setModal(null);
        }}
        title={
          modal?.kind === 'refund'
            ? 'Refund this order?'
            : modal
              ? `Mark order as ${modal.next.toLowerCase()}?`
              : 'Update order'
        }
        footer={
          <>
            <Button variant="ghost" onClick={() => setModal(null)} disabled={busy}>
              Cancel
            </Button>
            <Button
              variant={
                modal?.kind === 'refund' ||
                modal?.next === 'CANCELLED' ||
                modal?.next === 'REJECTED'
                  ? 'danger'
                  : 'primary'
              }
              loading={busy}
              onClick={() => void submitModal()}
            >
              {modal?.kind === 'refund' ? (
                <>
                  <RefreshCw className="size-4" /> Refund &amp; cancel
                </>
              ) : (
                <>
                  <ArrowRight className="size-4" /> Update status
                </>
              )}
            </Button>
          </>
        }
      >
        {modal?.kind === 'refund' ? (
          <p className="text-sm leading-6 text-slate-600">
            Refunding marks the paid payment(s) as refunded, cancels the order, restores stock and notifies
            the buyer. This cannot be undone.
          </p>
        ) : (
          <p className="text-sm leading-6 text-slate-600">
            You are overriding the order status as an administrator. The buyer and seller can see the
            updated status in their dashboards.
          </p>
        )}
        {modal ? (
          <p className="mt-2 font-mono text-sm font-semibold text-brand-950">
            {modal.order.orderNumber} · {formatBdt(modal.order.totalAmount)}
          </p>
        ) : null}
        <label htmlFor="admin-order-note" className="mt-4 mb-1.5 block text-sm font-medium text-brand-900">
          Note (optional)
        </label>
        <Textarea
          id="admin-order-note"
          value={note}
          onChange={(event) => setNote(event.target.value)}
          placeholder="Shown in the order timeline and notifications"
          rows={3}
          maxLength={500}
        />
      </Modal>
    </div>
  );
}
