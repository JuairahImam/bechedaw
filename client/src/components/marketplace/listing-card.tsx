'use client';

import { ArrowRight, Eye, Heart, MapPin, Sparkles } from 'lucide-react';
import Link from 'next/link';

import { useWishlist } from '@/components/providers/wishlist-provider';
import { Badge } from '@/components/ui/card';
import { cn } from '@/lib/cn';
import { formatBdt } from '@/lib/format';
import { conditionText, conditionTone, listingLocation, primaryImage, refLabel } from '@/lib/listing';
import type { Listing } from '@/lib/types';

export function ListingCard({ listing, className }: { listing: Listing; className?: string }) {
  const { isWishlisted, toggle } = useWishlist();
  const image = primaryImage(listing);
  const saved = isWishlisted(listing.id);
  const location = listingLocation(listing);

  return (
    <article
      className={cn(
        'group surface relative flex flex-col overflow-hidden transition duration-200 hover:-translate-y-0.5 hover:shadow-lift',
        className,
      )}
    >
      <Link href={`/listings/${listing.id}`} className="relative block aspect-[4/3] overflow-hidden bg-brand-50">
        {image ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={image}
            alt={listing.title}
            className="size-full object-cover transition duration-300 group-hover:scale-[1.03]"
            loading="lazy"
          />
        ) : (
          <div className="flex size-full items-center justify-center bg-gradient-to-br from-brand-100 to-brand-50 text-sm font-semibold text-brand-400">
            No image
          </div>
        )}
        <div className="absolute left-3 top-3 flex flex-wrap gap-1.5">
          <Badge tone={conditionTone[listing.condition] ?? 'slate'} className="bg-white/95 backdrop-blur">
            {conditionText[listing.condition] ?? listing.condition}
          </Badge>
          {listing.isFeatured ? (
            <Badge tone="amber" className="bg-white/95 backdrop-blur">
              <Sparkles className="size-3" /> Featured
            </Badge>
          ) : null}
        </div>
      </Link>

      <button
        type="button"
        onClick={() => void toggle(listing.id, listing.title)}
        aria-label={saved ? 'Remove from wishlist' : 'Save to wishlist'}
        aria-pressed={saved}
        className={cn(
          'absolute right-3 top-3 inline-flex size-9 items-center justify-center rounded-full border shadow-sm backdrop-blur transition',
          saved
            ? 'border-rose-200 bg-white text-rose-500'
            : 'border-white/60 bg-white/85 text-slate-500 hover:text-rose-500',
        )}
      >
        <Heart className={cn('size-4', saved && 'fill-current')} />
      </button>

      <div className="flex flex-1 flex-col p-4">
        <Link href={`/listings/${listing.id}`} className="flex-1">
          <h3 className="line-clamp-2 text-sm font-bold leading-snug text-brand-950 transition group-hover:text-brand-700">
            {listing.title}
          </h3>
        </Link>

        <p className="mt-1 line-clamp-2 text-xs leading-5 text-slate-600">{listing.description}</p>
        <div className="mt-1.5 flex items-center gap-2 text-xs text-slate-500">
          <span className="font-semibold text-brand-700">{refLabel(listing.category, 'General')}</span>
          {location ? (
            <span className="flex min-w-0 items-center gap-0.5 truncate">
              <MapPin className="size-3 shrink-0" /> <span className="truncate">{location}</span>
            </span>
          ) : null}
        </div>

        <div className="mt-3 flex items-end justify-between gap-2">
          <div>
            <p className="text-lg font-extrabold text-brand-800">{formatBdt(listing.price)}</p>
            {listing.originalPrice && listing.originalPrice > listing.price ? (
              <p className="text-xs text-slate-400 line-through">{formatBdt(listing.originalPrice)}</p>
            ) : null}
          </div>
          <span className="flex items-center gap-1 text-[11px] text-slate-400">
            <Eye className="size-3" /> {listing.viewCount ?? 0}
          </span>
        </div>

        <div className="mt-2.5 flex items-center justify-between border-t border-brand-50 pt-2.5 text-xs text-slate-500">
          <span className="truncate">{refLabel(listing.seller, 'Bechedaw seller')}</span>
          {!listing.isAvailable ? <Badge tone="slate">Sold out</Badge> : null}
        </div>
        <Link href={`/listings/${listing.id}`} className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-brand-700 hover:underline">
          View details <ArrowRight className="size-3.5" />
        </Link>
      </div>
    </article>
  );
}
