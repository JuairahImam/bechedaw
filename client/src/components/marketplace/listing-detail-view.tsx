'use client';

import {
  ArrowLeft,
  Check,
  Eye,
  Heart,
  MapPin,
  Minus,
  Package,
  Plus,
  ShieldCheck,
  ShoppingCart,
  Sparkles,
  Star,
  Store,
  Truck,
} from 'lucide-react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useState } from 'react';

import { ListingCard } from '@/components/marketplace/listing-card';
import { useCart } from '@/components/providers/cart-provider';
import { useToast } from '@/components/providers/toast-provider';
import { useWishlist } from '@/components/providers/wishlist-provider';
import { Avatar } from '@/components/ui/avatar';
import { Button, buttonClasses } from '@/components/ui/button';
import { Badge, Card } from '@/components/ui/card';
import { EmptyState, ErrorState, LoadingBlock } from '@/components/ui/feedback';
import { StarRating } from '@/components/ui/star-rating';
import { cn } from '@/lib/cn';
import { formatBdt, formatDate, refId } from '@/lib/format';
import { useApiData } from '@/lib/hooks';
import {
  conditionText,
  conditionTone,
  listingLocation,
  primaryImage,
  refLabel,
  sortedImages,
} from '@/lib/listing';
import type { Listing, Pagination, RatingSummary, Review } from '@/lib/types';

interface ListingReviewResponse {
  items: Review[];
  summary: RatingSummary;
  pagination: Pagination;
}

interface SellerReviewResponse {
  items: Review[];
  trustScore: RatingSummary;
  pagination: Pagination;
}

export function ListingDetailView() {
  const params = useParams<{ id: string }>();
  const id = typeof params.id === 'string' ? params.id : params.id?.[0] ?? '';
  const router = useRouter();
  const { addItem } = useCart();
  const { success } = useToast();
  const { isWishlisted, toggle } = useWishlist();
  const [quantity, setQuantity] = useState(1);
  const [activeImage, setActiveImage] = useState(0);

  const listingState = useApiData<{ listing: Listing }>(id ? `/api/v1/listings/${id}` : null);
  const listing = listingState.data?.listing ?? null;

  const reviewsState = useApiData<ListingReviewResponse>(
    id ? `/api/v1/reviews/listing/${id}?limit=10` : null,
  );

  const sellerId = listing ? refId(listing.seller) : '';
  const sellerName = listing ? refLabel(listing.seller, 'Bechedaw seller') : 'Seller';
  const categorySlug =
    listing && typeof listing.category === 'object' ? listing.category.slug ?? '' : '';

  const sellerReviewsState = useApiData<SellerReviewResponse>(
    sellerId ? `/api/v1/reviews/seller/${sellerId}?limit=3` : null,
  );
  const relatedState = useApiData<{ items: Listing[]; pagination: Pagination }>(
    categorySlug ? `/api/v1/listings?category=${encodeURIComponent(categorySlug)}&limit=4` : null,
  );

  if (listingState.loading) return <LoadingBlock label="Loading listing…" className="py-24" />;

  if (listingState.error || !listing) {
    return (
      <div className="page-wrap py-16">
        <ErrorState
          message={listingState.error ?? 'This listing could not be found.'}
          onRetry={listingState.reload}
        />
        <div className="mt-5 text-center">
          <Link href="/listings" className={buttonClasses('outline', 'sm')}>
            <ArrowLeft className="size-4" /> Back to all listings
          </Link>
        </div>
      </div>
    );
  }

  const images = sortedImages(listing);
  const currentImage = images[Math.min(activeImage, Math.max(images.length - 1, 0))]?.url;
  const saved = isWishlisted(listing.id);
  const location = listingLocation(listing);
  const maxQuantity = listing.stockQuantity && listing.stockQuantity > 0 ? listing.stockQuantity : 99;
  const outOfStock = !listing.isAvailable || (listing.stockQuantity !== undefined && listing.stockQuantity <= 0);
  const discount =
    listing.originalPrice && listing.originalPrice > listing.price
      ? Math.round(((listing.originalPrice - listing.price) / listing.originalPrice) * 100)
      : 0;

  const addToCart = (goToCheckout = false) => {
    addItem(
      {
        listingId: listing.id,
        title: listing.title,
        slug: listing.slug,
        price: listing.price,
        image: primaryImage(listing),
        stockQuantity: listing.stockQuantity,
        sellerId,
        sellerName,
        location,
      },
      quantity,
    );
    success(`Added ${quantity} × "${listing.title}" to your cart`);
    if (goToCheckout) router.push('/checkout');
  };

  const reviewSummary = reviewsState.data?.summary;
  const reviews = reviewsState.data?.items ?? [];
  const related = (relatedState.data?.items ?? []).filter((item) => item.id !== listing.id).slice(0, 4);
  const sellerTrust = sellerReviewsState.data?.trustScore;
  const sellerReviews = sellerReviewsState.data?.items ?? [];

  return (
    <div className="page-wrap py-8">
      <nav className="mb-5 flex flex-wrap items-center gap-1.5 text-xs font-medium text-slate-500">
        <Link href="/" className="hover:text-brand-700">
          Home
        </Link>
        <span>/</span>
        <Link href="/listings" className="hover:text-brand-700">
          Listings
        </Link>
        {typeof listing.category === 'object' && listing.category.name ? (
          <>
            <span>/</span>
            <Link
              href={`/listings?category=${encodeURIComponent(listing.category.slug ?? '')}`}
              className="hover:text-brand-700"
            >
              {listing.category.name}
            </Link>
          </>
        ) : null}
        <span>/</span>
        <span className="max-w-[200px] truncate text-brand-900">{listing.title}</span>
      </nav>

      <div className="grid gap-8 lg:grid-cols-[1.1fr_0.9fr]">
        {/* Gallery */}
        <div>
          <div className="surface relative overflow-hidden">
            <div className="relative aspect-[4/3] bg-brand-50">
              {currentImage ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={currentImage} alt={listing.title} className="size-full object-contain" />
              ) : (
                <div className="flex size-full items-center justify-center text-sm font-semibold text-brand-400">
                  No images provided
                </div>
              )}
              <div className="absolute left-4 top-4 flex flex-wrap gap-2">
                <Badge tone={conditionTone[listing.condition] ?? 'slate'} className="bg-white/95 backdrop-blur">
                  {conditionText[listing.condition] ?? listing.condition}
                </Badge>
                {listing.isFeatured ? (
                  <Badge tone="amber" className="bg-white/95 backdrop-blur">
                    <Sparkles className="size-3" /> Featured
                  </Badge>
                ) : null}
                {outOfStock ? <Badge tone="rose">Unavailable</Badge> : null}
              </div>
              <button
                type="button"
                onClick={() => void toggle(listing.id, listing.title)}
                className={cn(
                  'absolute right-4 top-4 inline-flex size-10 items-center justify-center rounded-full border bg-white/90 shadow-sm backdrop-blur transition',
                  saved ? 'border-rose-200 text-rose-500' : 'border-white text-slate-500 hover:text-rose-500',
                )}
                aria-label={saved ? 'Remove from wishlist' : 'Save to wishlist'}
              >
                <Heart className={cn('size-4.5', saved && 'fill-current')} />
              </button>
            </div>
          </div>

          {images.length > 1 ? (
            <div className="mt-3 grid grid-cols-5 gap-2.5 sm:grid-cols-6">
              {images.map((image, index) => (
                <button
                  key={`${image.url}-${index}`}
                  type="button"
                  onClick={() => setActiveImage(index)}
                  className={cn(
                    'aspect-square overflow-hidden rounded-xl border-2 bg-white transition',
                    index === activeImage
                      ? 'border-brand-500 ring-2 ring-brand-200'
                      : 'border-brand-100 hover:border-brand-300',
                  )}
                  aria-label={`View image ${index + 1}`}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={image.url} alt="" className="size-full object-cover" />
                </button>
              ))}
            </div>
          ) : null}

          {/* Seller card */}
          <Card className="mt-6 p-5">
            <div className="flex items-start gap-3">
              <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-brand-100 text-brand-700">
                <Store className="size-5" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Sold by</p>
                <h2 className="mt-0.5 truncate text-base font-bold text-brand-950">{sellerName}</h2>
                <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                  <span className="inline-flex items-center gap-1 text-brand-700">
                    <ShieldCheck className="size-3.5" /> Verified seller
                  </span>
                  {sellerTrust && sellerTrust.totalReviews > 0 ? (
                    <span className="inline-flex items-center gap-1">
                      <Star className="size-3.5 fill-amber-400 text-amber-400" />
                      {sellerTrust.averageRating.toFixed(1)} ({sellerTrust.totalReviews} seller reviews)
                    </span>
                  ) : (
                    <span>New on Bechedaw</span>
                  )}
                </div>
              </div>
            </div>
            {sellerReviews.length > 0 ? (
              <div className="mt-4 space-y-2.5 border-t border-brand-50 pt-4">
                {sellerReviews.slice(0, 2).map((review) => (
                  <div key={review.id} className="rounded-xl bg-brand-50/60 p-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-brand-900">
                        {refLabel(review.reviewer, 'Buyer')}
                      </span>
                      <StarRating value={review.rating} size="sm" />
                    </div>
                    <p className="mt-1 line-clamp-2 text-xs leading-5 text-slate-600">{review.comment}</p>
                  </div>
                ))}
              </div>
            ) : null}
          </Card>
        </div>

        {/* Purchase panel */}
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={conditionTone[listing.condition] ?? 'slate'}>
              {conditionText[listing.condition] ?? listing.condition}
            </Badge>
            {typeof listing.category === 'object' && listing.category.name ? (
              <Link
                href={`/listings?category=${encodeURIComponent(listing.category.slug ?? '')}`}
                className="text-xs font-semibold text-brand-700 hover:underline"
              >
                {listing.category.name}
              </Link>
            ) : null}
            <span className="ml-auto inline-flex items-center gap-1 text-xs text-slate-400">
              <Eye className="size-3.5" /> {listing.viewCount} views
            </span>
          </div>

          <h1 className="mt-3 text-2xl font-extrabold leading-tight tracking-tight text-brand-950 sm:text-3xl">
            {listing.title}
          </h1>

          {location ? (
            <p className="mt-2.5 inline-flex items-center gap-1.5 text-sm text-slate-600">
              <MapPin className="size-4 text-brand-600" /> {location}
            </p>
          ) : null}

          <div className="mt-5 flex flex-wrap items-end gap-3">
            <span className="text-3xl font-extrabold text-brand-800">{formatBdt(listing.price)}</span>
            {discount > 0 && listing.originalPrice ? (
              <>
                <span className="text-base text-slate-400 line-through">
                  {formatBdt(listing.originalPrice)}
                </span>
                <Badge tone="rose">-{discount}%</Badge>
              </>
            ) : null}
          </div>

          <div className="mt-5 space-y-2.5 rounded-2xl border border-brand-100 bg-brand-50/60 p-4 text-sm text-slate-700">
            <p className="flex items-center gap-2">
              <Package className="size-4 text-brand-600" />
              {outOfStock
                ? 'This item is currently unavailable.'
                : `${listing.stockQuantity ?? 1} in stock · ships from ${listing.location?.district || listing.location?.division || 'Bangladesh'}`}
            </p>
            <p className="flex items-center gap-2">
              <Truck className="size-4 text-brand-600" />
              Delivery ৳60 inside Dhaka · ৳120 outside Dhaka
            </p>
            <p className="flex items-center gap-2">
              <ShieldCheck className="size-4 text-brand-600" />
              Pay securely with Stripe or SSLCommerz at checkout
            </p>
          </div>

          {!outOfStock ? (
            <div className="mt-5 space-y-3">
              <div className="flex items-center gap-3">
                <span className="text-sm font-semibold text-brand-950">Quantity</span>
                <div className="inline-flex items-center rounded-xl border border-brand-200 bg-white">
                  <button
                    type="button"
                    onClick={() => setQuantity((value) => Math.max(1, value - 1))}
                    disabled={quantity <= 1}
                    className="inline-flex size-10 items-center justify-center rounded-l-xl text-brand-800 transition hover:bg-brand-50 disabled:opacity-40"
                    aria-label="Decrease quantity"
                  >
                    <Minus className="size-4" />
                  </button>
                  <span className="w-10 text-center text-sm font-bold text-brand-950">{quantity}</span>
                  <button
                    type="button"
                    onClick={() => setQuantity((value) => Math.min(maxQuantity, value + 1))}
                    disabled={quantity >= maxQuantity}
                    className="inline-flex size-10 items-center justify-center rounded-r-xl text-brand-800 transition hover:bg-brand-50 disabled:opacity-40"
                    aria-label="Increase quantity"
                  >
                    <Plus className="size-4" />
                  </button>
                </div>
                <span className="text-xs text-slate-500">Max {maxQuantity}</span>
              </div>

              <div className="grid gap-2.5 sm:grid-cols-2">
                <Button size="lg" onClick={() => addToCart(false)}>
                  <ShoppingCart className="size-4.5" /> Add to cart
                </Button>
                <Button size="lg" variant="outline" onClick={() => addToCart(true)}>
                  Buy now
                </Button>
              </div>
              <Button
                variant="ghost"
                onClick={() => void toggle(listing.id, listing.title)}
                className="w-full"
              >
                <Heart className={cn('size-4', saved && 'fill-rose-500 text-rose-500')} />
                {saved ? 'Saved in wishlist' : 'Save to wishlist'}
              </Button>
            </div>
          ) : (
            <div className="mt-5 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
              This listing is no longer available for purchase. Explore similar items below.
            </div>
          )}

          {/* Description */}
          <div className="surface mt-6 p-5">
            <h2 className="text-base font-bold text-brand-950">Description</h2>
            <p className="mt-3 whitespace-pre-line text-sm leading-7 text-slate-700">
              {listing.description}
            </p>
            <dl className="mt-5 grid grid-cols-2 gap-3 border-t border-brand-50 pt-4 text-xs">
              <div>
                <dt className="font-semibold uppercase tracking-wider text-slate-400">Condition</dt>
                <dd className="mt-1 font-semibold text-brand-900">
                  {conditionText[listing.condition] ?? listing.condition}
                </dd>
              </div>
              <div>
                <dt className="font-semibold uppercase tracking-wider text-slate-400">Listed on</dt>
                <dd className="mt-1 font-semibold text-brand-900">{formatDate(listing.createdAt)}</dd>
              </div>
              <div>
                <dt className="font-semibold uppercase tracking-wider text-slate-400">Listing ID</dt>
                <dd className="mt-1 font-mono text-[11px] text-slate-600">{listing.id}</dd>
              </div>
              <div>
                <dt className="font-semibold uppercase tracking-wider text-slate-400">Availability</dt>
                <dd className="mt-1 inline-flex items-center gap-1 font-semibold text-brand-900">
                  {outOfStock ? (
                    'Unavailable'
                  ) : (
                    <>
                      <Check className="size-3.5 text-brand-600" /> In stock
                    </>
                  )}
                </dd>
              </div>
            </dl>
          </div>
        </div>
      </div>

      {/* Reviews */}
      <section className="mt-12">
        <h2 className="text-xl font-extrabold tracking-tight text-brand-950">Buyer reviews</h2>
        {reviewsState.loading ? (
          <div className="mt-4 h-40 animate-pulse rounded-2xl bg-brand-100/60" />
        ) : reviewsState.error ? (
          <ErrorState className="mt-4" message={reviewsState.error} onRetry={reviewsState.reload} />
        ) : reviews.length === 0 ? (
          <EmptyState
            className="mt-4"
            icon={<Star className="size-6" />}
            title="No reviews for this listing yet"
            description="Reviews can be left by buyers after their order is marked delivered."
          />
        ) : (
          <div className="mt-4 grid gap-6 lg:grid-cols-[280px_1fr]">
            <Card className="h-fit p-5">
              <div className="text-center">
                <p className="text-4xl font-extrabold text-brand-900">
                  {(reviewSummary?.averageRating ?? 0).toFixed(1)}
                </p>
                <StarRating value={reviewSummary?.averageRating ?? 0} className="mt-1.5" />
                <p className="mt-1 text-xs text-slate-500">
                  Based on {reviewSummary?.totalReviews ?? reviews.length} review
                  {(reviewSummary?.totalReviews ?? reviews.length) === 1 ? '' : 's'}
                </p>
                <p className="mt-1 text-xs font-semibold text-brand-600">
                  {reviewSummary?.positivePercentage ?? 0}% positive
                </p>
              </div>
              <div className="mt-4 space-y-1.5">
                {([5, 4, 3, 2, 1] as const).map((star) => {
                  const count = reviewSummary?.breakdown?.[String(star) as '1'] ?? 0;
                  const total = reviewSummary?.totalReviews || 1;
                  return (
                    <div key={star} className="flex items-center gap-2 text-xs text-slate-600">
                      <span className="w-3 font-semibold">{star}</span>
                      <Star className="size-3 fill-amber-400 text-amber-400" />
                      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-brand-100">
                        <div
                          className="h-full rounded-full bg-brand-500"
                          style={{ width: `${Math.round((count / total) * 100)}%` }}
                        />
                      </div>
                      <span className="w-5 text-right">{count}</span>
                    </div>
                  );
                })}
              </div>
            </Card>

            <div className="space-y-3">
              {reviews.map((review) => (
                <Card key={review.id} className="p-4">
                  <div className="flex flex-wrap items-center gap-3">
                    <Avatar
                      name={typeof review.reviewer === 'object' ? review.reviewer.name : 'Buyer'}
                      src={typeof review.reviewer === 'object' ? review.reviewer.profileImage : null}
                      size="sm"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-bold text-brand-950">
                        {refLabel(review.reviewer, 'Verified buyer')}
                      </p>
                      <p className="text-[11px] text-slate-400">{formatDate(review.createdAt)}</p>
                    </div>
                    <StarRating value={review.rating} size="sm" />
                  </div>
                  <p className="mt-3 text-sm leading-6 text-slate-700">{review.comment}</p>
                </Card>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Related */}
      {related.length > 0 ? (
        <section className="mt-12">
          <div className="mb-5 flex flex-wrap items-end justify-between gap-2">
            <div>
              <p className="text-xs font-bold uppercase tracking-widest text-brand-600">You may also like</p>
              <h2 className="mt-1 text-xl font-extrabold tracking-tight text-brand-950">Similar listings</h2>
            </div>
            {categorySlug ? (
              <Link href={`/listings?category=${encodeURIComponent(categorySlug)}`} className="link-green text-sm font-semibold">
                View category
              </Link>
            ) : null}
          </div>
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {related.map((item) => (
              <ListingCard key={item.id} listing={item} />
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}
