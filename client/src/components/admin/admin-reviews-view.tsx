'use client';

import {
  Eye,
  EyeOff,
  Search,
  Star,
  Trash2,
} from 'lucide-react';
import Link from 'next/link';
import { useState, type FormEvent } from 'react';

import { useToast } from '@/components/providers/toast-provider';
import { Button } from '@/components/ui/button';
import { Card, StatusBadge } from '@/components/ui/card';
import { EmptyState, ErrorState, LoadingBlock } from '@/components/ui/feedback';
import { Input, Select, Textarea } from '@/components/ui/form';
import { Modal } from '@/components/ui/modal';
import { Pagination } from '@/components/ui/pagination';
import { StarRating } from '@/components/ui/star-rating';
import { apiFetch } from '@/lib/api';
import { errorMessage, formatDateTime, refId, refName, totalPagesOf } from '@/lib/format';
import { useApiData } from '@/lib/hooks';
import type { Pagination as PaginationMeta, Review, ReviewStatus } from '@/lib/types';

type ReviewAction =
  | { kind: 'status'; review: Review; status: ReviewStatus }
  | { kind: 'delete'; review: Review };

export function AdminReviewsView() {
  const { success, error: toastError } = useToast();
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [rating, setRating] = useState('');
  const [page, setPage] = useState(1);

  const query = new URLSearchParams({ page: String(page), limit: '10' });
  if (search) query.set('search', search);
  if (status) query.set('status', status);
  if (rating) query.set('rating', rating);

  const state = useApiData<{ items: Review[]; pagination: PaginationMeta }>(
    `/api/v1/admin/reviews?${query.toString()}`,
  );

  const [action, setAction] = useState<ReviewAction | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  const reviews = state.data?.items ?? [];

  const submitSearch = (event: FormEvent) => {
    event.preventDefault();
    setSearch(searchInput.trim());
    setPage(1);
  };

  const openAction = (next: ReviewAction) => {
    setAction(next);
    setNote('');
  };

  const submitAction = async () => {
    if (!action) return;
    setBusy(true);
    try {
      if (action.kind === 'status') {
        await apiFetch(`/api/v1/admin/reviews/${action.review.id}/status`, {
          method: 'PATCH',
          body: JSON.stringify({
            status: action.status,
            ...(note.trim() ? { note: note.trim() } : {}),
          }),
        });
        success(
          action.status === 'PUBLISHED'
            ? 'Review published.'
            : 'Review hidden from public listing and seller pages.',
        );
      } else {
        await apiFetch(`/api/v1/admin/reviews/${action.review.id}`, { method: 'DELETE' });
        success('Review permanently deleted.');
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

  return (
    <div className="space-y-5">
      <div>
        <p className="text-xs font-bold uppercase tracking-widest text-brand-600">Administration</p>
        <h1 className="mt-1 inline-flex items-center gap-2 text-2xl font-extrabold tracking-tight text-brand-950">
          <Star className="size-6 text-amber-500" /> Reviews
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Moderate buyer reviews — hide abusive content, republish restored reviews or delete spam.
        </p>
      </div>

      <Card className="p-4">
        <form onSubmit={submitSearch} className="grid gap-3 sm:grid-cols-[1fr_auto_auto_auto]">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
            <Input
              value={searchInput}
              onChange={(event) => setSearchInput(event.target.value)}
              placeholder="Search review text…"
              className="pl-9"
              aria-label="Search reviews"
            />
          </div>
          <Select
            value={status}
            onChange={(event) => {
              setStatus(event.target.value);
              setPage(1);
            }}
            aria-label="Filter by review status"
            className="sm:w-40"
          >
            <option value="">Any status</option>
            <option value="PUBLISHED">Published</option>
            <option value="HIDDEN">Hidden</option>
          </Select>
          <Select
            value={rating}
            onChange={(event) => {
              setRating(event.target.value);
              setPage(1);
            }}
            aria-label="Filter by rating"
            className="sm:w-36"
          >
            <option value="">Any rating</option>
            {[5, 4, 3, 2, 1].map((value) => (
              <option key={value} value={value}>
                {value} star{value === 1 ? '' : 's'}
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
        <LoadingBlock label="Loading reviews…" />
      ) : reviews.length === 0 ? (
        <EmptyState
          icon={<Star className="size-6" />}
          title="No reviews match these filters"
          description="Reviews submitted by buyers for delivered orders will appear here."
        />
      ) : (
        <>
          <div className="space-y-3">
            {reviews.map((review) => {
              const listingId = refId(review.listing);
              const listingName = refName(review.listing, 'Listing');
              return (
                <Card key={review.id} className="p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <StarRating value={review.rating} size="sm" />
                        <StatusBadge status={review.status} />
                      </div>
                      <p className="mt-1.5 text-sm font-bold text-brand-950">
                        {typeof review.listing === 'object' && review.listing?.id ? (
                          <Link
                            href={`/listings/${listingId}`}
                            target="_blank"
                            className="hover:text-brand-700"
                          >
                            {listingName}
                          </Link>
                        ) : (
                          listingName
                        )}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-500">
                        By {refName(review.reviewer, 'Buyer')} · Seller:{' '}
                        {refName(review.seller, 'Seller')} · {formatDateTime(review.createdAt)}
                      </p>
                    </div>
                    <div className="flex shrink-0 flex-wrap gap-2">
                      {review.status === 'PUBLISHED' ? (
                        <Button
                          variant="outline"
                          size="sm"
                          className="border-amber-300 text-amber-800 hover:border-amber-400 hover:bg-amber-50"
                          onClick={() => openAction({ kind: 'status', review, status: 'HIDDEN' })}
                        >
                          <EyeOff className="size-3.5" /> Hide
                        </Button>
                      ) : (
                        <Button
                          size="sm"
                          onClick={() => openAction({ kind: 'status', review, status: 'PUBLISHED' })}
                        >
                          <Eye className="size-3.5" /> Publish
                        </Button>
                      )}
                      <Button
                        variant="ghost"
                        size="sm"
                        className="text-rose-600 hover:bg-rose-50"
                        onClick={() => openAction({ kind: 'delete', review })}
                      >
                        <Trash2 className="size-3.5" /> Delete
                      </Button>
                    </div>
                  </div>
                  <p className="mt-3 rounded-xl bg-brand-50/60 p-3.5 text-sm leading-6 text-slate-700">
                    {review.comment}
                  </p>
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
          action?.kind === 'delete'
            ? 'Delete this review?'
            : action?.status === 'HIDDEN'
              ? 'Hide this review?'
              : 'Publish this review?'
        }
        footer={
          <>
            <Button variant="ghost" onClick={() => setAction(null)} disabled={busy}>
              Cancel
            </Button>
            <Button
              variant={action?.kind === 'delete' || action?.status === 'HIDDEN' ? 'danger' : 'primary'}
              loading={busy}
              onClick={() => void submitAction()}
            >
              {action?.kind === 'delete' ? (
                <>
                  <Trash2 className="size-4" /> Delete permanently
                </>
              ) : action?.status === 'HIDDEN' ? (
                <>
                  <EyeOff className="size-4" /> Hide review
                </>
              ) : (
                <>
                  <Eye className="size-4" /> Publish review
                </>
              )}
            </Button>
          </>
        }
      >
        <p className="text-sm leading-6 text-slate-600">
          {action?.kind === 'delete'
            ? 'Deleting removes the review permanently from listings and seller ratings. This cannot be undone.'
            : action?.status === 'HIDDEN'
              ? 'Hidden reviews are excluded from public listing ratings and seller trust scores but kept for audit purposes.'
              : 'Publishing makes the review visible on the listing page and includes it in rating calculations.'}
        </p>
        {action ? (
          <p className="mt-2 line-clamp-2 rounded-lg bg-brand-50 p-2.5 text-xs italic text-slate-600">
            “{action.review.comment}”
          </p>
        ) : null}
        {action?.kind === 'status' ? (
          <>
            <label htmlFor="review-note" className="mt-4 mb-1.5 block text-sm font-medium text-brand-900">
              Moderation note (optional)
            </label>
            <Textarea
              id="review-note"
              value={note}
              onChange={(event) => setNote(event.target.value)}
              placeholder="Internal note recorded in the audit log"
              rows={3}
              maxLength={500}
            />
          </>
        ) : null}
      </Modal>
    </div>
  );
}
