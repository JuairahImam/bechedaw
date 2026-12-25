'use client';

import { Archive, Pencil, PlusCircle, Sparkles, Tags } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';

import { AuthGuard } from '@/components/auth-guard';
import { useToast } from '@/components/providers/toast-provider';
import { Button, buttonClasses } from '@/components/ui/button';
import { Card, StatusBadge } from '@/components/ui/card';
import { EmptyState, ErrorState, LoadingBlock } from '@/components/ui/feedback';
import { Modal } from '@/components/ui/modal';
import { Pagination } from '@/components/ui/pagination';
import { apiFetch } from '@/lib/api';
import { errorMessage, formatBdt, formatDate, totalPagesOf } from '@/lib/format';
import { useApiData } from '@/lib/hooks';
import { primaryImage } from '@/lib/listing';
import type { Listing, Pagination as PaginationMeta } from '@/lib/types';

function SellerListingsContent() {
  const { success, error: toastError } = useToast();
  const [page, setPage] = useState(1);
  const state = useApiData<{ items: Listing[]; pagination: PaginationMeta }>(
    `/api/v1/listings/my?page=${page}&limit=10`,
  );
  const [archiving, setArchiving] = useState<Listing | null>(null);
  const [busy, setBusy] = useState(false);

  const requestFeature = async (id: string) => {
    setBusy(true);
    try {
      await apiFetch(`/api/v1/listings/${id}/feature-request`, { method: 'POST' });
      success('Feature request sent for admin review.');
      state.reload();
    } catch (err) { toastError(errorMessage(err)); }
    finally { setBusy(false); }
  };

  const confirmArchive = async () => {
    if (!archiving) return;
    setBusy(true);
    try {
      await apiFetch(`/api/v1/listings/${archiving.id}`, { method: 'DELETE' });
      success('Listing archived.');
      setArchiving(null);
      state.reload();
    } catch (err) {
      toastError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const items = state.data?.items ?? [];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="inline-flex items-center gap-2 text-2xl font-extrabold tracking-tight text-brand-950">
            <Tags className="size-6 text-brand-600" /> My Listings
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            {state.data?.pagination.total ?? 0} listing(s) · new and edited listings wait for admin approval.
          </p>
        </div>
        <Link href="/dashboard/seller/listings/new" className={buttonClasses('primary', 'md')}>
          <PlusCircle className="size-4" /> New listing
        </Link>
      </div>

      {state.error ? (
        <ErrorState message={state.error} onRetry={state.reload} />
      ) : state.loading ? (
        <LoadingBlock label="Loading your listings…" />
      ) : items.length === 0 ? (
        <EmptyState
          icon={<Tags className="size-6" />}
          title="You haven't listed anything yet"
          description="Turn unused items into extra taka. Create your first listing in a couple of minutes."
          action={
            <Link href="/dashboard/seller/listings/new" className={buttonClasses('primary', 'sm')}>
              <PlusCircle className="size-4" /> Create listing
            </Link>
          }
        />
      ) : (
        <>
          <div className="space-y-3">
            {items.map((listing) => {
              const image = primaryImage(listing);
              return (
                <Card key={listing.id} className="p-4">
                  <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
                    <div className="h-24 w-full shrink-0 overflow-hidden rounded-xl bg-brand-50 sm:h-20 sm:w-24">
                      {image ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={image} alt={listing.title} className="size-full object-cover" />
                      ) : (
                        <div className="flex size-full items-center justify-center text-[10px] font-semibold text-brand-400">
                          No image
                        </div>
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <StatusBadge status={listing.status} />
                        {!listing.isAvailable ? <StatusBadge status="CANCELLED" /> : null}
                        {listing.isFeatured ? (
                          <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold uppercase text-amber-800">
                            Featured
                          </span>
                        ) : null}
                      </div>
                      <Link
                        href={`/listings/${listing.id}`}
                        className="mt-1.5 line-clamp-1 block text-sm font-bold text-brand-950 hover:text-brand-700"
                      >
                        {listing.title}
                      </Link>
                      <p className="mt-1 text-xs text-slate-500">
                        {formatBdt(listing.price)} · Stock {listing.stockQuantity ?? 1} ·{' '}
                        {listing.viewCount} views · Listed {formatDate(listing.createdAt)}
                      </p>
                      {listing.status === 'REJECTED' && listing.rejectionReason ? (
                        <p className="mt-1.5 rounded-lg bg-rose-50 px-2.5 py-1.5 text-xs text-rose-700">
                          Rejected: {listing.rejectionReason}
                        </p>
                      ) : null}
                      {listing.status === 'PENDING' ? (
                        <p className="mt-1.5 text-xs text-amber-700">
                          Awaiting admin moderation — not yet visible publicly.
                        </p>
                      ) : null}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        href={`/dashboard/seller/listings/${listing.id}/edit`}
                        className={buttonClasses('outline', 'sm')}
                      >
                        <Pencil className="size-3.5" /> Edit
                      </Link>
                      {listing.status === 'APPROVED' && listing.isAvailable && !listing.isFeatured && (
                        <Button variant="outline" size="sm" disabled={busy || Boolean(listing.featureRequestedAt)}
                          onClick={() => void requestFeature(listing.id)}>
                          <Sparkles className="size-3.5" /> {listing.featureRequestedAt ? 'Feature requested' : 'Request feature'}
                        </Button>
                      )}
                      {listing.status !== 'ARCHIVED' ? (
                        <Button variant="ghost" size="sm" onClick={() => setArchiving(listing)}>
                          <Archive className="size-3.5" /> Archive
                        </Button>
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
        open={Boolean(archiving)}
        onClose={() => setArchiving(null)}
        title="Archive this listing?"
        footer={
          <>
            <Button variant="ghost" onClick={() => setArchiving(null)} disabled={busy}>
              Keep active
            </Button>
            <Button variant="danger" loading={busy} onClick={() => void confirmArchive()}>
              Archive listing
            </Button>
          </>
        }
      >
        <p className="text-sm leading-6 text-slate-600">
          &ldquo;{archiving?.title}&rdquo; will be hidden from the marketplace. You can still see it
          here, but it cannot be republished by editing.
        </p>
      </Modal>
    </div>
  );
}

export function SellerListingsView() {
  return (
    <AuthGuard requireApprovedSeller>
      <SellerListingsContent />
    </AuthGuard>
  );
}
