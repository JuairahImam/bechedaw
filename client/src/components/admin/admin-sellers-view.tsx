'use client';

import {
  CheckCircle2,
  Eye,
  PauseCircle,
  Search,
  ShieldAlert,
  Store,
} from 'lucide-react';
import { useState, type FormEvent } from 'react';

import { useToast } from '@/components/providers/toast-provider';
import { Button } from '@/components/ui/button';
import { Badge, Card, RoleBadge, StatusBadge } from '@/components/ui/card';
import { EmptyState, ErrorState, LoadingBlock } from '@/components/ui/feedback';
import { Input, Select, Textarea } from '@/components/ui/form';
import { Modal } from '@/components/ui/modal';
import { Pagination } from '@/components/ui/pagination';
import { apiFetch } from '@/lib/api';
import { errorMessage, formatBdt, formatDate, refName, totalPagesOf } from '@/lib/format';
import { useApiData } from '@/lib/hooks';
import type {
  AdminSellerOverview,
  ManagedSeller,
  Pagination as PaginationMeta,
} from '@/lib/types';

const STATUS_FILTERS = ['APPROVED', 'PENDING', 'SUSPENDED', 'REJECTED'] as const;

function SellerOverviewModal({
  sellerId,
  onClose,
}: {
  sellerId: string | null;
  onClose: () => void;
}) {
  const state = useApiData<AdminSellerOverview>(
    sellerId ? `/api/v1/admin/sellers/${sellerId}/overview` : null,
  );

  return (
    <Modal open={Boolean(sellerId)} onClose={onClose} title="Seller overview" maxWidth="max-w-3xl">
      {state.loading ? (
        <LoadingBlock label="Loading seller overview…" className="py-10" />
      ) : state.error || !state.data ? (
        <ErrorState message={state.error ?? 'Could not load seller overview'} onRetry={state.reload} />
      ) : (
        <div className="space-y-5">
          <div className="grid gap-3 rounded-xl border border-brand-100 bg-brand-50/50 p-4 text-sm sm:grid-cols-2">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Seller</p>
              <p className="mt-0.5 font-semibold text-brand-950">
                {state.data.seller.name || 'Unnamed seller'}
              </p>
              <p className="text-xs text-slate-500">{state.data.seller.email}</p>
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Account state</p>
              <div className="mt-1 flex flex-wrap gap-1.5">
                <RoleBadge role={state.data.seller.role} />
                <StatusBadge status={state.data.seller.sellerStatus} />
                {state.data.seller.isBanned ? <Badge tone="rose">Banned</Badge> : null}
              </div>
            </div>
          </div>

          <div>
            <h3 className="text-sm font-bold text-brand-950">
              Listings ({state.data.listings.length})
            </h3>
            {state.data.listings.length === 0 ? (
              <p className="mt-2 text-sm text-slate-500">No listings created yet.</p>
            ) : (
              <ul className="mt-2 max-h-60 divide-y divide-brand-50 overflow-y-auto rounded-xl border border-brand-100">
                {state.data.listings.map((listing) => (
                  <li key={listing.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 text-sm">
                    <div className="min-w-0">
                      <p className="line-clamp-1 font-semibold text-brand-950">{listing.title}</p>
                      <p className="text-[11px] text-slate-500">
                        {formatBdt(listing.price)} · {refName(listing.category, 'Category')} ·{' '}
                        {listing.viewCount} views · {formatDate(listing.createdAt)}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      {listing.isFeatured ? <Badge tone="amber">Featured</Badge> : null}
                      <StatusBadge status={listing.status} />
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div>
            <h3 className="text-sm font-bold text-brand-950">Sales ({state.data.sales.length})</h3>
            {state.data.sales.length === 0 ? (
              <p className="mt-2 text-sm text-slate-500">No sales recorded yet.</p>
            ) : (
              <ul className="mt-2 max-h-60 divide-y divide-brand-50 overflow-y-auto rounded-xl border border-brand-100">
                {state.data.sales.map((sale) => (
                  <li key={sale.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 text-sm">
                    <div className="min-w-0">
                      <p className="font-mono text-xs font-bold text-brand-900">{sale.orderNumber}</p>
                      <p className="text-[11px] text-slate-500">
                        Buyer: {refName(sale.buyer)} · {formatDate(sale.createdAt)}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <StatusBadge status={sale.status} />
                      <StatusBadge status={sale.paymentStatus} />
                      <span className="text-xs font-bold text-brand-800">{formatBdt(sale.totalAmount)}</span>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </Modal>
  );
}

export function AdminSellersView() {
  const { success, error: toastError } = useToast();
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);

  const query = new URLSearchParams({ page: String(page), limit: '10' });
  if (search) query.set('search', search);
  if (status) query.set('status', status);

  const state = useApiData<{ sellers: ManagedSeller[]; pagination: PaginationMeta }>(
    `/api/v1/admin/sellers?${query.toString()}`,
  );

  const [overviewId, setOverviewId] = useState<string | null>(null);
  const [suspendTarget, setSuspendTarget] = useState<ManagedSeller | null>(null);
  const [suspendNote, setSuspendNote] = useState('');
  const [restoreTarget, setRestoreTarget] = useState<ManagedSeller | null>(null);
  const [busy, setBusy] = useState(false);

  const sellers = state.data?.sellers ?? [];

  const submitSearch = (event: FormEvent) => {
    event.preventDefault();
    setSearch(searchInput.trim());
    setPage(1);
  };

  const suspendSeller = async () => {
    if (!suspendTarget) return;
    setBusy(true);
    try {
      await apiFetch(`/api/v1/admin/sellers/${suspendTarget.id}/suspend`, {
        method: 'PATCH',
        body: JSON.stringify(suspendNote.trim() ? { note: suspendNote.trim() } : {}),
      });
      success(`${suspendTarget.name || suspendTarget.email} has been suspended.`);
      setSuspendTarget(null);
      setSuspendNote('');
      state.reload();
    } catch (err) {
      toastError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const restoreSeller = async () => {
    if (!restoreTarget) return;
    setBusy(true);
    try {
      await apiFetch(`/api/v1/admin/sellers/${restoreTarget.id}/restore`, {
        method: 'PATCH',
        body: JSON.stringify({}),
      });
      success(`${restoreTarget.name || restoreTarget.email} has been restored.`);
      setRestoreTarget(null);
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
          <Store className="size-6 text-brand-600" /> Sellers
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Manage approved sellers — suspend accounts that break the rules or restore them after review.
        </p>
      </div>

      <Card className="p-4">
        <form onSubmit={submitSearch} className="grid gap-3 sm:grid-cols-[1fr_auto_auto]">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
            <Input
              value={searchInput}
              onChange={(event) => setSearchInput(event.target.value)}
              placeholder="Search seller name, email or business…"
              className="pl-9"
              aria-label="Search sellers"
            />
          </div>
          <Select
            value={status}
            onChange={(event) => {
              setStatus(event.target.value);
              setPage(1);
            }}
            aria-label="Filter sellers by status"
            className="sm:w-44"
          >
            <option value="">All seller statuses</option>
            {STATUS_FILTERS.map((value) => (
              <option key={value} value={value}>
                {value.charAt(0) + value.slice(1).toLowerCase()}
              </option>
            ))}
          </Select>
          <Button type="submit">Search</Button>
        </form>
      </Card>

      {state.error ? (
        <ErrorState message={state.error} onRetry={state.reload} />
      ) : state.loading ? (
        <LoadingBlock label="Loading sellers…" />
      ) : sellers.length === 0 ? (
        <EmptyState
          icon={<Store className="size-6" />}
          title="No sellers found"
          description="Try clearing the filters. Sellers appear here once they apply or are promoted."
        />
      ) : (
        <>
          <div className="space-y-3">
            {sellers.map((seller) => (
              <Card key={seller.id} className="p-4 sm:p-5">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="truncate text-base font-bold text-brand-950">
                        {seller.businessName || seller.name || 'Unnamed seller'}
                      </h2>
                      <RoleBadge role={seller.role} />
                      <StatusBadge status={seller.sellerStatus} />
                      {seller.isBanned ? <Badge tone="rose">Banned</Badge> : null}
                    </div>
                    <p className="mt-1 truncate text-xs text-slate-500">
                      {seller.name ? `${seller.name} · ` : ''}
                      {seller.email}
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-400">
                      Seller ID: <span className="font-mono">{seller.id}</span>
                      {seller.createdAt ? ` · Joined ${formatDate(seller.createdAt)}` : ''}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Button variant="ghost" size="sm" onClick={() => setOverviewId(seller.id)}>
                      <Eye className="size-3.5" /> Overview
                    </Button>
                    {seller.sellerStatus === 'APPROVED' ? (
                      <Button
                        variant="outline"
                        size="sm"
                        className="border-amber-300 text-amber-800 hover:border-amber-400 hover:bg-amber-50"
                        onClick={() => {
                          setSuspendTarget(seller);
                          setSuspendNote('');
                        }}
                      >
                        <PauseCircle className="size-3.5" /> Suspend
                      </Button>
                    ) : null}
                    {seller.sellerStatus === 'SUSPENDED' ? (
                      <Button variant="primary" size="sm" onClick={() => setRestoreTarget(seller)}>
                        <CheckCircle2 className="size-3.5" /> Restore
                      </Button>
                    ) : null}
                  </div>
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

      <SellerOverviewModal sellerId={overviewId} onClose={() => setOverviewId(null)} />

      <Modal
        open={Boolean(suspendTarget)}
        onClose={() => setSuspendTarget(null)}
        title="Suspend this seller?"
        footer={
          <>
            <Button variant="ghost" onClick={() => setSuspendTarget(null)} disabled={busy}>
              Cancel
            </Button>
            <Button variant="danger" loading={busy} onClick={() => void suspendSeller()}>
              <ShieldAlert className="size-4" /> Suspend seller
            </Button>
          </>
        }
      >
        <p className="text-sm leading-6 text-slate-600">
          Suspending blocks the seller from publishing listings and managing orders. Their listings stay
          in the database but the seller hub becomes inaccessible until restored.
        </p>
        {suspendTarget ? (
          <p className="mt-2 text-sm font-semibold text-brand-950">
            {suspendTarget.businessName || suspendTarget.name || suspendTarget.email}
          </p>
        ) : null}
        <label htmlFor="suspend-note" className="mt-4 mb-1.5 block text-sm font-medium text-brand-900">
          Note for the seller (optional)
        </label>
        <Textarea
          id="suspend-note"
          value={suspendNote}
          onChange={(event) => setSuspendNote(event.target.value)}
          placeholder="Explain why the account is suspended and what they can do"
          rows={3}
          maxLength={500}
        />
      </Modal>

      <Modal
        open={Boolean(restoreTarget)}
        onClose={() => setRestoreTarget(null)}
        title="Restore this seller?"
        footer={
          <>
            <Button variant="ghost" onClick={() => setRestoreTarget(null)} disabled={busy}>
              Cancel
            </Button>
            <Button loading={busy} onClick={() => void restoreSeller()}>
              <CheckCircle2 className="size-4" /> Restore seller
            </Button>
          </>
        }
      >
        <p className="text-sm leading-6 text-slate-600">
          Restoring returns the seller account to approved status and lets them manage listings and sales
          again.
        </p>
        {restoreTarget ? (
          <p className="mt-2 text-sm font-semibold text-brand-950">
            {restoreTarget.businessName || restoreTarget.name || restoreTarget.email}
          </p>
        ) : null}
      </Modal>
    </div>
  );
}
