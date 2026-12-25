'use client';

import {
  Archive,
  CheckCircle2,
  ExternalLink,
  Search,
  Sparkles,
  Tags,
  XCircle,
} from 'lucide-react';
import Link from 'next/link';
import { useState, type FormEvent } from 'react';

import { useToast } from '@/components/providers/toast-provider';
import { Button, buttonClasses } from '@/components/ui/button';
import { Badge, Card, StatusBadge } from '@/components/ui/card';
import { EmptyState, ErrorState, LoadingBlock } from '@/components/ui/feedback';
import { Input, Select, Textarea } from '@/components/ui/form';
import { Modal } from '@/components/ui/modal';
import { Pagination } from '@/components/ui/pagination';
import { apiFetch } from '@/lib/api';
import { cn } from '@/lib/cn';
import { errorMessage, formatBdt, formatDate, totalPagesOf } from '@/lib/format';
import { useApiData } from '@/lib/hooks';
import {
  conditionText,
  conditionTone,
  listingLocation,
  primaryImage,
  refLabel,
} from '@/lib/listing';
import type { Category, Listing, Pagination as PaginationMeta } from '@/lib/types';

const TABS: Array<{ value: string; label: string }> = [
  { value: 'PENDING', label: 'Pending' },
  { value: '', label: 'All' },
  { value: 'APPROVED', label: 'Approved' },
  { value: 'REJECTED', label: 'Rejected' },
  { value: 'ARCHIVED', label: 'Archived' },
];

type ModerationAction = 'approve' | 'reject' | 'archive';

export function AdminListingsView() {
  const { success, error: toastError } = useToast();
  const [status, setStatus] = useState('PENDING');
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState('newest');
  const [category, setCategory] = useState('');
  const [condition, setCondition] = useState('');
  const categories = useApiData<{ categories: Category[] }>('/api/v1/categories');
  const [page, setPage] = useState(1);

  const query = new URLSearchParams({ page: String(page), limit: '10', sort });
  if (status) query.set('status', status);
  if (search) query.set('search', search);
  if (category) query.set('category', category);
  if (condition) query.set('condition', condition);

  const state = useApiData<{ items: Listing[]; pagination: PaginationMeta }>(
    `/api/v1/admin/listings?${query.toString()}`,
  );

  const [action, setAction] = useState<{ listing: Listing; kind: ModerationAction } | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [featureBusy, setFeatureBusy] = useState<string | null>(null);

  const items = state.data?.items ?? [];

  const submitSearch = (event: FormEvent) => {
    event.preventDefault();
    setSearch(searchInput.trim());
    setPage(1);
  };

  const submitAction = async () => {
    if (!action) return;
    const { listing, kind } = action;
    setBusy(true);
    try {
      if (kind === 'approve') {
        await apiFetch(`/api/v1/admin/listings/${listing.id}/approve`, {
          method: 'PATCH',
          body: JSON.stringify(note.trim() ? { note: note.trim() } : {}),
        });
        success(`"${listing.title}" approved and published.`);
      } else if (kind === 'reject') {
        const trimmed = note.trim();
        if (trimmed.length < 5) {
          toastError('Please provide a rejection reason of at least 5 characters.');
          setBusy(false);
          return;
        }
        await apiFetch(`/api/v1/admin/listings/${listing.id}/reject`, {
          method: 'PATCH',
          body: JSON.stringify({ reason: trimmed }),
        });
        success(`"${listing.title}" rejected.`);
      } else {
        await apiFetch(`/api/v1/admin/listings/${listing.id}`, { method: 'DELETE' });
        success(`"${listing.title}" archived and removed from the marketplace.`);
      }
      setAction(null);
      setNote('');
      state.reload();
    } catch (err) {
      toastError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const toggleFeature = async (listing: Listing) => {
    setFeatureBusy(listing.id);
    try {
      await apiFetch(`/api/v1/admin/listings/${listing.id}/feature`, {
        method: 'PATCH',
        body: JSON.stringify({ isFeatured: !listing.isFeatured }),
      });
      success(listing.isFeatured ? 'Listing removed from featured.' : 'Listing featured on the homepage.');
      state.reload();
    } catch (err) {
      toastError(errorMessage(err));
    } finally {
      setFeatureBusy(null);
    }
  };

  const openAction = (listing: Listing, kind: ModerationAction) => {
    setAction({ listing, kind });
    setNote('');
  };

  return (
    <div className="space-y-5">
      <div>
        <p className="text-xs font-bold uppercase tracking-widest text-brand-600">Administration</p>
        <h1 className="mt-1 inline-flex items-center gap-2 text-2xl font-extrabold tracking-tight text-brand-950">
          <Tags className="size-6 text-brand-600" /> Listing Moderation
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Approve new listings, reject policy violations, feature standout items and archive removals.
        </p>
      </div>

      <Card className="space-y-3 p-4">
        <div className="flex flex-wrap gap-1.5">
          {TABS.map((tab) => (
            <button
              key={tab.value}
              type="button"
              onClick={() => {
                setStatus(tab.value);
                setPage(1);
              }}
              className={cn(
                'rounded-full px-3.5 py-1.5 text-xs font-semibold transition',
                status === tab.value
                  ? 'bg-brand-600 text-white shadow-sm'
                  : 'bg-brand-50 text-brand-800 hover:bg-brand-100',
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>
        <form onSubmit={submitSearch} className="grid gap-2 sm:grid-cols-[1fr_auto_auto]">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
            <Input
              value={searchInput}
              onChange={(event) => setSearchInput(event.target.value)}
              placeholder="Search listing title or description…"
              className="pl-9"
              aria-label="Search listings"
            />
          </div>
          <Select
            value={sort}
            onChange={(event) => {
              setSort(event.target.value);
              setPage(1);
            }}
            aria-label="Sort listings"
            className="sm:w-40"
          >
            <option value="newest">Newest first</option>
            <option value="oldest">Oldest first</option>
            <option value="price_asc">Price low → high</option>
            <option value="price_desc">Price high → low</option>
            <option value="popular">Most viewed</option>
          </Select>
          <Button type="submit" variant="outline">
            Search
          </Button>
          <div className="grid gap-3 sm:col-span-full sm:grid-cols-2">
            <Select aria-label="Filter by category" value={category} onChange={(event) => { setCategory(event.target.value); setPage(1); }}>
              <option value="">All categories</option>
              {categories.data?.categories.map((item) => <option key={item.id} value={item.slug}>{item.name}</option>)}
            </Select>
            <Select aria-label="Filter by condition" value={condition} onChange={(event) => { setCondition(event.target.value); setPage(1); }}>
              <option value="">All conditions</option>
              {Object.entries(conditionText).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </Select>
          </div>
        </form>
      </Card>

      {state.error ? (
        <ErrorState message={state.error} onRetry={state.reload} />
      ) : state.loading ? (
        <LoadingBlock label="Loading listings…" />
      ) : items.length === 0 ? (
        <EmptyState
          icon={<Tags className="size-6" />}
          title={status === 'PENDING' ? 'No listings waiting for review' : 'No listings found'}
          description={
            status === 'PENDING'
              ? 'New seller listings will appear here for moderation.'
              : 'Try a different status tab or clear your search.'
          }
          action={
            status !== '' ? (
              <Button variant="outline" size="sm" onClick={() => setStatus('')}>
                View all listings
              </Button>
            ) : undefined
          }
        />
      ) : (
        <>
          <div className="space-y-4">
            {items.map((listing) => {
              const image = primaryImage(listing);
              const isFeaturedBusy = featureBusy === listing.id;
              return (
                <Card key={listing.id} className="overflow-hidden">
                  <div className="flex flex-col gap-4 p-4 sm:flex-row sm:p-5">
                    <div className="h-32 w-full shrink-0 overflow-hidden rounded-xl bg-brand-50 sm:h-28 sm:w-36">
                      {image ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={image} alt={listing.title} className="size-full object-cover" />
                      ) : (
                        <div className="flex size-full items-center justify-center text-xs font-semibold text-brand-400">
                          No image
                        </div>
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <StatusBadge status={listing.status} />
                        <Badge tone={conditionTone[listing.condition] ?? 'slate'}>
                          {conditionText[listing.condition] ?? listing.condition}
                        </Badge>
                        {listing.isFeatured ? (
                          <Badge tone="amber">
                            <Sparkles className="size-3" /> Featured
                          </Badge>
                        ) : null}
                        {!listing.isAvailable ? <Badge tone="rose">Unavailable</Badge> : null}
                      </div>

                      <h2 className="mt-1.5 line-clamp-2 text-sm font-bold text-brand-950 sm:text-base">
                        {listing.status === 'APPROVED' ? (
                          <Link href={`/listings/${listing.id}`} className="hover:text-brand-700">
                            {listing.title}
                          </Link>
                        ) : (
                          listing.title
                        )}
                      </h2>

                      <p className="mt-1 text-xs text-slate-500">
                        {formatBdt(listing.price)} · Seller: {refLabel(listing.seller, 'Seller')} ·
                        Category: {refLabel(listing.category, 'Uncategorized')}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {listingLocation(listing)} · Stock {listing.stockQuantity ?? 1} · Listed{' '}
                        {formatDate(listing.createdAt)} · {listing.viewCount} views
                      </p>

                      {listing.rejectionReason ? (
                        <p className="mt-2 rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700">
                          <span className="font-semibold">Rejection reason:</span>{' '}
                          {listing.rejectionReason}
                        </p>
                      ) : null}
                      {listing.moderationNote && listing.status === 'APPROVED' ? (
                        <p className="mt-2 text-xs text-slate-500">
                          Moderation note: {listing.moderationNote}
                        </p>
                      ) : null}

                      <p className="mt-2 line-clamp-2 text-xs leading-5 text-slate-500">
                        {listing.description}
                      </p>
                    </div>

                    <div className="flex shrink-0 flex-wrap content-start gap-2 sm:flex-col">
                      {listing.status === 'PENDING' || listing.status === 'REJECTED' ? (
                        <Button size="sm" onClick={() => openAction(listing, 'approve')}>
                          <CheckCircle2 className="size-3.5" /> Approve
                        </Button>
                      ) : null}
                      {listing.status === 'PENDING' || listing.status === 'APPROVED' ? (
                        <Button
                          size="sm"
                          variant="outline"
                          className="border-rose-300 text-rose-700 hover:border-rose-400 hover:bg-rose-50"
                          onClick={() => openAction(listing, 'reject')}
                        >
                          <XCircle className="size-3.5" /> Reject
                        </Button>
                      ) : null}
                      {listing.featureRequestedAt ? <span className="text-xs font-semibold text-amber-700">Feature requested</span> : null}
                      {listing.status === 'APPROVED' ? (
                        <Button
                          size="sm"
                          variant={listing.isFeatured ? 'secondary' : 'outline'}
                          loading={isFeaturedBusy}
                          onClick={() => void toggleFeature(listing)}
                        >
                          <Sparkles className="size-3.5" />
                          {listing.isFeatured ? 'Unfeature' : 'Feature'}
                        </Button>
                      ) : null}
                      {listing.status !== 'ARCHIVED' ? (
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => openAction(listing, 'archive')}
                        >
                          <Archive className="size-3.5" /> Archive
                        </Button>
                      ) : null}
                      {listing.status === 'APPROVED' ? (
                        <Link
                          href={`/listings/${listing.id}`}
                          className={buttonClasses('ghost', 'sm')}
                          target="_blank"
                        >
                          <ExternalLink className="size-3.5" /> View
                        </Link>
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
        open={Boolean(action)}
        onClose={() => {
          if (!busy) setAction(null);
        }}
        title={
          action?.kind === 'approve'
            ? 'Approve listing?'
            : action?.kind === 'reject'
              ? 'Reject listing?'
              : 'Archive listing?'
        }
        footer={
          <>
            <Button variant="ghost" onClick={() => setAction(null)} disabled={busy}>
              Cancel
            </Button>
            <Button
              variant={action?.kind === 'approve' ? 'primary' : 'danger'}
              loading={busy}
              onClick={() => void submitAction()}
            >
              {action?.kind === 'approve' ? (
                <>
                  <CheckCircle2 className="size-4" /> Approve listing
                </>
              ) : action?.kind === 'reject' ? (
                <>
                  <XCircle className="size-4" /> Reject listing
                </>
              ) : (
                <>
                  <Archive className="size-4" /> Archive listing
                </>
              )}
            </Button>
          </>
        }
      >
        <p className="text-sm leading-6 text-slate-600">
          {action?.kind === 'approve'
            ? 'The listing becomes visible in the public marketplace immediately and the seller is notified.'
            : action?.kind === 'reject'
              ? 'The seller is notified with your reason (5–500 characters) and can edit and resubmit the listing.'
              : 'Archiving hides the listing from the marketplace and marks it unavailable. The seller cannot edit archived listings.'}
        </p>
        {action ? (
          <p className="mt-2 text-sm font-semibold text-brand-950">{action.listing.title}</p>
        ) : null}
        {action?.kind !== 'archive' ? (
          <>
            <label htmlFor="moderation-note" className="mt-4 mb-1.5 block text-sm font-medium text-brand-900">
              {action?.kind === 'reject' ? 'Rejection reason (5–500 characters)' : 'Note (optional)'}
            </label>
            <Textarea
              id="moderation-note"
              value={note}
              onChange={(event) => setNote(event.target.value)}
              placeholder={
                action?.kind === 'reject'
                  ? 'Explain why this listing cannot be published…'
                  : 'Optional internal moderation note…'
              }
              rows={3}
              maxLength={500}
            />
          </>
        ) : null}
      </Modal>
    </div>
  );
}
