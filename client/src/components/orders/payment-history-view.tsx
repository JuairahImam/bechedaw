'use client';

import { CreditCard } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';

import { AuthGuard } from '@/components/auth-guard';
import { Card, StatusBadge } from '@/components/ui/card';
import { EmptyState, ErrorState, LoadingBlock } from '@/components/ui/feedback';
import { Select } from '@/components/ui/form';
import { Pagination } from '@/components/ui/pagination';
import { formatBdt, formatDateTime, refId, refName, totalPagesOf } from '@/lib/format';
import { useApiData } from '@/lib/hooks';
import type { Pagination as PaginationMeta, Payment } from '@/lib/types';

function History({ seller }: { seller: boolean }) {
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState('');
  const [provider, setProvider] = useState('');
  const query = new URLSearchParams({ page: String(page), limit: '10' });
  if (status) query.set('status', status);
  if (provider) query.set('provider', provider);
  const state = useApiData<{ items: Payment[]; pagination: PaginationMeta }>(
    `/api/v1/payments/${seller ? 'seller' : 'my'}?${query}`,
  );
  return <div className="space-y-5">
    <div>
      <h1 className="flex items-center gap-2 text-2xl font-extrabold text-brand-950">
        <CreditCard className="size-6 text-brand-600" /> {seller ? 'Sales payments' : 'My payments'}
      </h1>
      <p className="mt-1 text-sm text-slate-600">Review payment attempts and their current status.</p>
    </div>
    <Card className="grid gap-3 p-4 sm:grid-cols-2">
      <label className="space-y-1 text-sm font-semibold">Status
        <Select value={status} onChange={e => { setStatus(e.target.value); setPage(1); }}>
          <option value="">All statuses</option>
          {['PENDING', 'PAID', 'FAILED', 'CANCELLED', 'REFUNDED'].map(s => <option key={s}>{s}</option>)}
        </Select>
      </label>
      <label className="space-y-1 text-sm font-semibold">Provider
        <Select value={provider} onChange={e => { setProvider(e.target.value); setPage(1); }}>
          <option value="">All providers</option><option value="STRIPE">Stripe</option>
          <option value="SSLCOMMERZ">SSLCommerz</option>
        </Select>
      </label>
    </Card>
    {state.loading ? <LoadingBlock label="Loading payments…" /> : state.error ?
      <ErrorState message={state.error} onRetry={state.reload} /> : !state.data?.items.length ?
      <EmptyState title="No payments found" description="Payments matching these filters will appear here." /> :
      <div className="space-y-3">
        {state.data.items.map(payment => <Card key={payment.id} className="space-y-3 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-lg font-bold text-brand-950">{formatBdt(payment.amount)}</span>
            <StatusBadge status={payment.status} />
          </div>
          <p className="break-all text-xs text-slate-600">{payment.transactionId}</p>
          <p className="text-sm text-slate-600">{payment.provider === 'STRIPE' ? 'Stripe' : 'SSLCommerz'} · {formatDateTime(payment.createdAt)}</p>
          {payment.refundState && <p className="text-sm text-slate-600">Refund {payment.refundState.toLowerCase()}</p>}
          <Link className="link-green text-sm font-semibold" href={`/dashboard/user/orders/${refId(payment.order)}`}>
            View {refName(payment.order, 'order')}
          </Link>
        </Card>)}
        <Pagination page={page} totalPages={totalPagesOf(state.data.pagination)} onChange={setPage} />
      </div>}
  </div>;
}

export function PaymentHistoryView({ seller = false }: { seller?: boolean }) {
  return <AuthGuard requireApprovedSeller={seller}><History seller={seller} /></AuthGuard>;
}
