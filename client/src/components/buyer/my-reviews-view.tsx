'use client';

import {
  MessageSquareText,
  Pencil,
  Star,
  Trash2,
} from 'lucide-react';
import Link from 'next/link';
import { useState, type FormEvent } from 'react';

import { useToast } from '@/components/providers/toast-provider';
import { Button, buttonClasses } from '@/components/ui/button';
import { Card, StatusBadge } from '@/components/ui/card';
import { EmptyState, ErrorState, LoadingBlock } from '@/components/ui/feedback';
import { Modal } from '@/components/ui/modal';
import { StarRating } from '@/components/ui/star-rating';
import { apiFetch } from '@/lib/api';
import { errorMessage, formatDateTime, refId, refName, totalPagesOf } from '@/lib/format';
import { useApiData } from '@/lib/hooks';
import type { Pagination, Review } from '@/lib/types';
import { Pagination as PaginationNav } from '@/components/ui/pagination';

export function MyReviewsView() {
  const { success, error: toastError } = useToast();
  const [page, setPage] = useState(1);
  const state = useApiData<{ items: Review[]; pagination: Pagination }>(
    `/api/v1/reviews/my?page=${page}&limit=10`,
  );

  const [editing, setEditing] = useState<Review | null>(null);
  const [editRating, setEditRating] = useState(5);
  const [editComment, setEditComment] = useState('');
  const [saving, setSaving] = useState(false);

  const [deleting, setDeleting] = useState<Review | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  const openEdit = (review: Review) => {
    setEditing(review);
    setEditRating(review.rating);
    setEditComment(review.comment);
  };

  const saveEdit = async (event: FormEvent) => {
    event.preventDefault();
    if (!editing) return;
    if (editComment.trim().length < 2) {
      toastError('Comment must be at least 2 characters.');
      return;
    }
    setSaving(true);
    try {
      await apiFetch(`/api/v1/reviews/${editing.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ rating: editRating, comment: editComment.trim() }),
      });
      success('Review updated.');
      setEditing(null);
      state.reload();
    } catch (err) {
      toastError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleting) return;
    setDeleteBusy(true);
    try {
      await apiFetch(`/api/v1/reviews/${deleting.id}`, { method: 'DELETE' });
      success('Review deleted.');
      setDeleting(null);
      state.reload();
    } catch (err) {
      toastError(errorMessage(err));
    } finally {
      setDeleteBusy(false);
    }
  };

  const reviews = state.data?.items ?? [];

  return (
    <div className="space-y-5">
      <div>
        <h1 className="inline-flex items-center gap-2 text-2xl font-extrabold tracking-tight text-brand-950">
          <Star className="size-6 text-amber-500" /> My Reviews
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Reviews you have written for delivered orders. Edit or remove them anytime.
        </p>
      </div>

      {state.error ? (
        <ErrorState message={state.error} onRetry={state.reload} />
      ) : state.loading ? (
        <LoadingBlock label="Loading reviews…" />
      ) : reviews.length === 0 ? (
        <EmptyState
          icon={<MessageSquareText className="size-6" />}
          title="You haven't written any reviews yet"
          description="Once an order is marked delivered, you can rate and review it from the order page."
          action={
            <Link href="/dashboard/user/orders" className={buttonClasses('primary', 'sm')}>
              View my orders
            </Link>
          }
        />
      ) : (
        <>
          <div className="space-y-3">
            {reviews.map((review) => (
              <Card key={review.id} className="p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <StarRating value={review.rating} size="sm" />
                      <StatusBadge status={review.status} />
                    </div>
                    <p className="mt-1.5 text-sm font-bold text-brand-950">
                      {typeof review.listing === 'object' && review.listing?.id ? (
                        <Link href={`/listings/${refId(review.listing)}`} className="hover:text-brand-700">
                          {refName(review.listing, 'Listing')}
                        </Link>
                      ) : (
                        'Listing'
                      )}
                    </p>
                    <p className="text-xs text-slate-400">
                      Reviewed {formatDateTime(review.createdAt)}
                      {review.updatedAt !== review.createdAt
                        ? ` · edited ${formatDateTime(review.updatedAt)}`
                        : ''}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <Button variant="outline" size="sm" onClick={() => openEdit(review)}>
                      <Pencil className="size-3.5" /> Edit
                    </Button>
                    <Button variant="ghost" size="sm" onClick={() => setDeleting(review)}>
                      <Trash2 className="size-3.5 text-rose-500" /> Delete
                    </Button>
                  </div>
                </div>
                <p className="mt-3 text-sm leading-6 text-slate-700">{review.comment}</p>
              </Card>
            ))}
          </div>
          <PaginationNav
            page={page}
            totalPages={totalPagesOf(state.data?.pagination)}
            onChange={setPage}
          />
        </>
      )}

      <Modal
        open={Boolean(editing)}
        onClose={() => setEditing(null)}
        title="Edit review"
        footer={
          <>
            <Button variant="ghost" onClick={() => setEditing(null)} disabled={saving}>
              Cancel
            </Button>
            <Button loading={saving} onClick={(event) => void saveEdit(event)}>
              Save changes
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <div>
            <p className="mb-1.5 text-sm font-medium text-brand-900">Rating</p>
            <StarRating value={editRating} onChange={setEditRating} size="lg" />
          </div>
          <div>
            <label htmlFor="edit-review-comment" className="mb-1.5 block text-sm font-medium text-brand-900">
              Comment
            </label>
            <textarea
              id="edit-review-comment"
              value={editComment}
              onChange={(event) => setEditComment(event.target.value)}
              rows={4}
              maxLength={2000}
              minLength={2}
              className="input-base resize-y"
            />
          </div>
        </div>
      </Modal>

      <Modal
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        title="Delete this review?"
        footer={
          <>
            <Button variant="ghost" onClick={() => setDeleting(null)} disabled={deleteBusy}>
              Keep review
            </Button>
            <Button variant="danger" loading={deleteBusy} onClick={() => void confirmDelete()}>
              Delete review
            </Button>
          </>
        }
      >
        <p className="text-sm leading-6 text-slate-600">
          This permanently removes your review from the listing and seller profile.
        </p>
      </Modal>
    </div>
  );
}
