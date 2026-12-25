'use client';

import {
  CreditCard,
  Eye,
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
import { errorMessage, formatBdt, formatDateTime, refName, totalPagesOf } from '@/lib/format';
import { useApiData } from '@/lib/hooks';
import type { Pagination as PaginationMeta, Payment } from '@/lib/types';

const PAYMENT_STATUSES = ['PAID', 'PENDING', 'FAILED', 'REFUNDED', 'CANCELLED'] as const;
const PROVIDERS = ['STRIPE', 'SSLCOMMERZ'] as const;

function TransactionDetailModal({
  paymentId,
  onClose,
}: {
  paymentId: string | null;
  onClose: () => void;
}) {
  const state = useApiData<{ transaction: Payment }>(
    paymentId ? `/api/v1/admin/transactions/${paymentId}` : null,
  );

  return (
    <Modal open={Boolean(paymentId)} onClose={onClose} title="Transaction details" maxWidth="max-w-xl">
      {state.loading ? (
        <LoadingBlock label="Loading transaction…" className="py-10" />
      ) : state.error || !state.data ? (
        <ErrorState message={state.error ?? 'Could not load transaction'} onRetry={state.reload} />
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-2xl font-extrabold text-brand-900">
              {formatBdt(state.data.transaction.amount)}
            </p>
            <StatusBadge status={state.data.transaction.status} />
          </div>
          <dl className="grid gap-3 rounded-xl border border-brand-100 bg-brand-50/50 p-4 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-xs font-semibold uppercase tracking-wider text-slate-400">Transaction ID</dt>
              <dd className="mt-0.5 break-all font-mono text-xs text-slate-700">
                {state.data.transaction.transactionId}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-semibold uppercase tracking-wider text-slate-400">Provider</dt>
              <dd className="mt-0.5 font-semibold text-brand-950">
                {state.data.transaction.provider === 'STRIPE' ? 'Stripe' : 'SSLCommerz'}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-semibold uppercase tracking-wider text-slate-400">Order</dt>
              <dd className="mt-0.5 font-semibold text-brand-950">
                {refName(state.data.transaction.order, 'Order')}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-semibold uppercase tracking-wider text-slate-400">Buyer</dt>
              <dd className="mt-0.5 font-semibold text-brand-950">
                {refName(state.data.transaction.buyer, 'Buyer')}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-semibold uppercase tracking-wider text-slate-400">Seller</dt>
              <dd className="mt-0.5 font-semibold text-brand-950">
                {refName(state.data.transaction.seller, 'Seller')}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-semibold uppercase tracking-wider text-slate-400">Created</dt>
              <dd className="mt-0.5 font-semibold text-brand-950">
                {formatDateTime(state.data.transaction.createdAt)}
              </dd>
            </div>
            {state.data.transaction.providerTransactionId ? (
              <div className="sm:col-span-2">
                <dt className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Provider transaction ID
                </dt>
                <dd className="mt-0.5 break-all font-mono text-xs text-slate-700">
                  {state.data.transaction.providerTransactionId}
                </dd>
              </div>
            ) : null}
            {state.data.transaction.verifiedAt ? (
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wider text-slate-400">Verified at</dt>
                <dd className="mt-0.5 font-semibold text-brand-950">
                  {formatDateTime(state.data.transaction.verifiedAt)}
                </dd>
              </div>
            ) : null}
            {state.data.transaction.failureReason ? (
              <div className="sm:col-span-2">
                <dt className="text-xs font-semibold uppercase tracking-wider text-slate-400">Failure reason</dt>
                <dd className="mt-0.5 text-xs leading-5 text-rose-700">
                  {state.data.transaction.failureReason}
                </dd>
              </div>
            ) : null}
          </dl>
          {state.data.transaction.providerResponse &&
          Object.keys(state.data.transaction.providerResponse).length > 0 ? (
            <div>
              <p className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-slate-400">
                Provider response
              </p>
              <pre className="max-h-48 overflow-auto rounded-xl border border-brand-100 bg-white p-3 font-mono text-[11px] leading-5 text-slate-600">
                {JSON.stringify(state.data.transaction.providerResponse, null, 2)}
              </pre>
            </div>
          ) : null}
        </div>
      )}
    </Modal>
  );
}

export function AdminTransactionsView() {
  const { success, error: toastError } = useToast();
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [provider, setProvider] = useState('');
  const [page, setPage] = useState(1);

  const query = new URLSearchParams({ page: String(page), limit: '10' });
  if (search) query.set('search', search);
  if (status) query.set('status', status);
  if (provider) query.set('provider', provider);

  const state = useApiData<{ items: Payment[]; pagination: PaginationMeta }>(
    `/api/v1/admin/transactions?${query.toString()}`,
  );

  const [detailId, setDetailId] = useState<string | null>(null);
  const [refundTarget, setRefundTarget] = useState<Payment | null>(null);
  const [refundNote, setRefundNote] = useState('');
  const [busy, setBusy] = useState(false);

  const items = state.data?.items ?? [];

  const submitSearch = (event: FormEvent) => {
    event.preventDefault();
    setSearch(searchInput.trim());
    setPage(1);
  };

  const submitRefund = async () => {
    if (!refundTarget) return;
    setBusy(true);
    try {
      await apiFetch(`/api/v1/admin/transactions/${refundTarget.id}/refund`, {
        method: 'POST',
        body: JSON.stringify(refundNote.trim() ? { note: refundNote.trim() } : {}),
      });
      success(`Transaction ${refundTarget.transactionId} refunded.`);
      setRefundTarget(null);
      setRefundNote('');
      state.reload();
    } catch (err) {
      toastError(errorMessage(err));
      setRefundTarget(null);
      state.reload();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <p className="text-xs font-bold uppercase tracking-widest text-brand-600">Administration</p>
        <h1 className="mt-1 inline-flex items-center gap-2 text-2xl font-extrabold tracking-tight text-brand-950">
          <CreditCard className="size-6 text-brand-600" /> Transactions
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Inspect payment attempts and refund paid transactions. Refunding also cancels the related order
          and restores stock for unshipped orders after provider confirmation.
        </p>
      </div>

      <Card className="p-4">
        <form onSubmit={submitSearch} className="grid gap-3 sm:grid-cols-[1fr_auto_auto_auto]">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
            <Input
              value={searchInput}
              onChange={(event) => setSearchInput(event.target.value)}
              placeholder="Transaction ID, buyer, seller or order…"
              className="pl-9"
              aria-label="Search transactions"
            />
          </div>
          <Select
            value={status}
            onChange={(event) => {
              setStatus(event.target.value);
              setPage(1);
            }}
            aria-label="Filter by payment status"
            className="sm:w-36"
          >
            <option value="">Any status</option>
            {PAYMENT_STATUSES.map((value) => (
              <option key={value} value={value}>
                {value.charAt(0) + value.slice(1).toLowerCase()}
              </option>
            ))}
          </Select>
          <Select
            value={provider}
            onChange={(event) => {
              setProvider(event.target.value);
              setPage(1);
            }}
            aria-label="Filter by provider"
            className="sm:w-40"
          >
            <option value="">Any provider</option>
            {PROVIDERS.map((value) => (
              <option key={value} value={value}>
                {value === 'STRIPE' ? 'Stripe' : 'SSLCommerz'}
              </option>
            ))}
          </Select>
          <Button type="submit" variant="outline">
            Search
          </Button>
        </form>
      </Card>

      {state.error ? (
        <ErrorState message={state.error} onRetry={state.reload} />
      ) : state.loading ? (
        <LoadingBlock label="Loading transactions…" />
      ) : items.length === 0 ? (
        <EmptyState
          icon={<CreditCard className="size-6" />}
          title="No transactions found"
          description="Payments initiated by buyers will show up here with their live provider status."
        />
      ) : (
        <>
          <div className="hidden overflow-hidden rounded-2xl border border-brand-100 bg-white lg:block">
            <table className="w-full text-left text-sm">
              <thead className="bg-brand-50/70 text-[11px] uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-bold">Transaction</th>
                  <th className="px-4 py-3 font-bold">Order / parties</th>
                  <th className="px-4 py-3 font-bold">Provider</th>
                  <th className="px-4 py-3 font-bold">Amount</th>
                  <th className="px-4 py-3 font-bold">Status</th>
                  <th className="px-4 py-3 text-right font-bold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-brand-50">
                {items.map((payment) => (
                  <tr key={payment.id} className="align-top transition hover:bg-brand-50/40">
                    <td className="px-4 py-3">
                      <p className="break-all font-mono text-[11px] font-semibold text-brand-950">
                        {payment.transactionId}
                      </p>
                      <p className="mt-0.5 text-[11px] text-slate-400">
                        {formatDateTime(payment.createdAt)}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-xs">
                      <p className="font-semibold text-brand-950">{refName(payment.order, 'Order')}</p>
                      <p className="mt-0.5 text-slate-500">Buyer: {refName(payment.buyer, 'Buyer')}</p>
                      <p className="text-slate-500">Seller: {refName(payment.seller, 'Seller')}</p>
                    </td>
                    <td className="px-4 py-3 text-xs font-semibold text-slate-700">
                      {payment.provider === 'STRIPE' ? 'Stripe' : 'SSLCommerz'}
                    </td>
                    <td className="px-4 py-3 text-sm font-extrabold text-brand-800">
                      {formatBdt(payment.amount)}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={payment.status} />
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap justify-end gap-1.5">
                        <Button variant="ghost" size="sm" onClick={() => setDetailId(payment.id)}>
                          <Eye className="size-3.5" /> View
                        </Button>
                        {payment.status === 'PAID' ? (
                          <Button
                            variant="outline"
                            size="sm"
                            className="border-violet-300 text-violet-700 hover:border-violet-400 hover:bg-violet-50"
                            onClick={() => {
                              setRefundTarget(payment);
                              setRefundNote('');
                            }}
                          >
                            <RefreshCw className="size-3.5" /> {payment.refundState === 'PROCESSING' ? 'Check refund' : 'Refund'}
                          </Button>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="space-y-3 lg:hidden">
            {items.map((payment) => (
              <Card key={payment.id} className="p-4">
                <div className="flex items-start justify-between gap-2">
                  <p className="break-all font-mono text-[11px] font-semibold text-brand-950">
                    {payment.transactionId}
                  </p>
                  <StatusBadge status={payment.status} />
                </div>
                <p className="mt-1 text-xs text-slate-500">
                  {formatDateTime(payment.createdAt)} · {payment.provider === 'STRIPE' ? 'Stripe' : 'SSLCommerz'}
                </p>
                <p className="mt-2 text-lg font-extrabold text-brand-800">{formatBdt(payment.amount)}</p>
                <p className="mt-1 text-xs text-slate-500">
                  Order {refName(payment.order, 'Order')} · Buyer: {refName(payment.buyer, 'Buyer')}
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <Button variant="ghost" size="sm" onClick={() => setDetailId(payment.id)}>
                    <Eye className="size-3.5" /> View
                  </Button>
                  {payment.status === 'PAID' ? (
                    <Button
                      variant="outline"
                      size="sm"
                      className="border-violet-300 text-violet-700"
                      onClick={() => {
                        setRefundTarget(payment);
                        setRefundNote('');
                      }}
                    >
                      <RefreshCw className="size-3.5" /> {payment.refundState === 'PROCESSING' ? 'Check refund' : 'Refund'}
                    </Button>
                  ) : null}
                </div>
              </Card>
            ))}
          </div>

          <Pagination
            page={page}
            totalPages={totalPagesOf(state.data?.pagination)}
            onChange={setPage}
          />
        </>
      )}

      <TransactionDetailModal paymentId={detailId} onClose={() => setDetailId(null)} />

      <Modal
        open={Boolean(refundTarget)}
        onClose={() => {
          if (!busy) setRefundTarget(null);
        }}
        title="Refund this transaction?"
        footer={
          <>
            <Button variant="ghost" onClick={() => setRefundTarget(null)} disabled={busy}>
              Cancel
            </Button>
            <Button variant="danger" loading={busy} onClick={() => void submitRefund()}>
              <RefreshCw className="size-4" /> Refund transaction
            </Button>
          </>
        }
      >
        <p className="text-sm leading-6 text-slate-600">
          The payment is marked refunded, its order is cancelled, item stock is restored and the buyer is
          notified. This cannot be undone.
        </p>
        {refundTarget ? (
          <p className="mt-2 text-sm font-semibold text-brand-950">
            {formatBdt(refundTarget.amount)} · {refundTarget.transactionId}
          </p>
        ) : null}
        <label htmlFor="refund-note" className="mt-4 mb-1.5 block text-sm font-medium text-brand-900">
          Refund note (optional)
        </label>
        <Textarea
          id="refund-note"
          value={refundNote}
          onChange={(event) => setRefundNote(event.target.value)}
          placeholder="Reason for the refund, shared with the buyer"
          rows={3}
          maxLength={500}
        />
      </Modal>
    </div>
  );
}
