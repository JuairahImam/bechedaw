'use client';

import { Heart, ShoppingBag } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';

import { AuthGuard } from '@/components/auth-guard';
import { ListingCard } from '@/components/marketplace/listing-card';
import { useWishlist } from '@/components/providers/wishlist-provider';
import { buttonClasses } from '@/components/ui/button';
import { CardGridSkeleton, EmptyState, ErrorState } from '@/components/ui/feedback';
import { Pagination as PaginationNav } from '@/components/ui/pagination';
import { totalPagesOf } from '@/lib/format';
import { useApiData } from '@/lib/hooks';
import type { Listing, Pagination } from '@/lib/types';

interface WishlistEntry extends Listing {
  wishlistedAt: string;
}

function WishlistContent() {
  const { ids, toggle } = useWishlist();
  const [page, setPage] = useState(1);
  const state = useApiData<{ items: WishlistEntry[]; pagination: Pagination }>(
    `/api/v1/wishlist?limit=20&page=${page}`,
  );

  const items = (state.data?.items ?? []).filter((item) => ids.has(item.id));

  return (
    <div className="page-wrap py-10">
      <div className="mb-7 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-widest text-brand-600">Saved for later</p>
          <h1 className="mt-1 inline-flex items-center gap-2 text-3xl font-extrabold tracking-tight text-brand-950">
            <Heart className="size-7 text-rose-500" /> My Wishlist
          </h1>
          <p className="mt-1.5 text-sm text-slate-600">
            {items.length} saved listing{items.length === 1 ? '' : 's'} — ready when you are.
          </p>
        </div>
        <Link href="/listings" className={buttonClasses('outline', 'sm')}>
          Keep browsing
        </Link>
      </div>

      {state.error ? (
        <ErrorState message={state.error} onRetry={state.reload} />
      ) : state.loading ? (
        <CardGridSkeleton count={4} />
      ) : items.length === 0 ? (
        <EmptyState
          icon={<Heart className="size-6" />}
          title="Your wishlist is empty"
          description="Tap the heart on any listing to save it here and compare your favourites later."
          action={
            <Link href="/listings" className={buttonClasses('primary', 'sm')}>
              <ShoppingBag className="size-4" /> Browse listings
            </Link>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {items.map((item) => (
            <div key={item.id} className="relative">
              <ListingCard listing={item} />
              <button
                type="button"
                onClick={() => void toggle(item.id, item.title)}
                className="mt-2 w-full rounded-lg border border-brand-100 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 transition hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600"
              >
                Remove from wishlist
              </button>
            </div>
          ))}
        </div>
      )}
      <PaginationNav page={page} totalPages={Math.max(page, totalPagesOf(state.data?.pagination))} onChange={setPage} className="mt-6" />
    </div>
  );
}

export function WishlistView() {
  return (
    <AuthGuard>
      <WishlistContent />
    </AuthGuard>
  );
}
