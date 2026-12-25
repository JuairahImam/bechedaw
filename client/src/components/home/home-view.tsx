'use client';

import {
  ArrowRight,
  BadgeCheck,
  HeartHandshake,
  Leaf,
  Search,
  ShieldCheck,
  Sparkles,
  Store,
  TrendingUp,
  Truck,
} from 'lucide-react';
import Link from 'next/link';
import { motion, useReducedMotion } from 'motion/react';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';

import { ListingCard } from '@/components/marketplace/listing-card';
import { buttonClasses } from '@/components/ui/button';
import { CardGridSkeleton, EmptyState, ErrorState } from '@/components/ui/feedback';
import { StarRating } from '@/components/ui/star-rating';
import { useApiData } from '@/lib/hooks';
import { formatBdt, refName } from '@/lib/format';
import type { Category, Listing, ListingStats, Pagination, Review } from '@/lib/types';

const categoryEmojis: Record<string, string> = {
  electronics: '📱',
  furniture: '🛋️',
  vehicles: '🚲',
  books: '📚',
  fashion: '👗',
  'home-appliances': '🧺',
  sports: '🏸',
  'kids-toys': '🧸',
  music: '🎸',
  'garden-outdoor': '🌿',
  collectibles: '🏺',
  'tools-diy': '🛠️',
};
const fallbackEmojis = ['🌿', '📦', '✨', '🛍️', '🎁', '🧰'];

export function HomeView() {
  const router = useRouter();
  const reduceMotion = useReducedMotion();
  const [query, setQuery] = useState('');

  const categories = useApiData<{ categories: Category[] }>('/api/v1/categories');
  const featured = useApiData<{ items: Listing[]; pagination: Pagination }>(
    '/api/v1/listings?featured=true&limit=8&sort=newest',
  );
  const fresh = useApiData<{ items: Listing[]; pagination: Pagination }>(
    '/api/v1/listings?limit=8&sort=newest',
  );
  const stats = useApiData<{ stats: ListingStats }>('/api/v1/listings/stats');
  const testimonials = useApiData<{ items: Review[] }>('/api/v1/reviews/testimonials?limit=3');

  const submitSearch = (event: FormEvent) => {
    event.preventDefault();
    const trimmed = query.trim();
    router.push(trimmed ? `/listings?search=${encodeURIComponent(trimmed)}` : '/listings');
  };

  const categoryList = (categories.data?.categories ?? []).slice(0, 8);
  const featuredItems = featured.data?.items ?? [];
  const freshItems = fresh.data?.items ?? [];

  return (
    <div>
      {/* Hero */}
      <section className="relative overflow-hidden border-b border-brand-100 bg-gradient-to-br from-brand-50 via-white to-emerald-50">
        <div className="pointer-events-none absolute -right-24 -top-24 size-96 rounded-full bg-brand-200/40 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-32 -left-20 size-80 rounded-full bg-emerald-200/40 blur-3xl" />
        <div className="page-wrap relative grid gap-10 py-14 lg:grid-cols-[1.15fr_0.85fr] lg:items-center lg:py-20">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full border border-brand-200 bg-white/80 px-3.5 py-1.5 text-xs font-semibold text-brand-800 shadow-sm">
              <Leaf className="size-3.5 text-brand-600" />
              Bangladesh&apos;s community pre-owned marketplace
            </span>
            <h1 className="mt-5 text-4xl font-extrabold leading-[1.1] tracking-tight text-brand-950 sm:text-5xl lg:text-[3.4rem]">
              Good things deserve
              <span className="block bg-gradient-to-r from-brand-700 to-emerald-500 bg-clip-text text-transparent">
                a second home.
              </span>
            </h1>
            <p className="mt-5 max-w-xl text-base leading-7 text-slate-600 sm:text-lg">
              Buy and sell pre-loved electronics, furniture, fashion and more with verified
              sellers, admin-moderated listings and secure checkout across all 8 divisions.
            </p>

            <form onSubmit={submitSearch} className="mt-7 flex max-w-xl flex-col gap-2 sm:flex-row">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-4 top-1/2 size-4.5 -translate-y-1/2 text-slate-400" />
                <input
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="What are you looking for? e.g. bicycle, laptop…"
                  className="input-base h-12 rounded-xl pl-11 shadow-soft"
                  aria-label="Search marketplace"
                />
              </div>
              <button type="submit" className={buttonClasses('primary', 'lg', 'h-12 px-6')}>
                Search <ArrowRight className="size-4" />
              </button>
            </form>

            <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-slate-600">
              <span className="inline-flex items-center gap-1.5">
                <BadgeCheck className="size-4 text-brand-600" /> {stats.data?.stats.totalApprovedListings ?? 0}+ live listings
              </span>
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="size-4 text-brand-600" /> Admin-moderated
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Truck className="size-4 text-brand-600" /> Home delivery nationwide
              </span>
            </div>

            <div className="mt-7 flex flex-wrap gap-3">
              <Link href="/listings" className={buttonClasses('primary', 'md')}>
                Browse listings <ArrowRight className="size-4" />
              </Link>
              <Link href="/sign-up?role=seller" className={buttonClasses('outline', 'md')}>
                <Store className="size-4" /> Start selling
              </Link>
            </div>
          </div>

          <motion.div
            className="relative"
            initial={reduceMotion ? false : { opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45 }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/marketplace-still-life.svg" alt="Illustration of a pre-owned lounge chair, vintage camera, books and plants" className="w-full rounded-[2rem] shadow-lift" />
            <div className="mt-3 flex flex-wrap justify-between gap-2 text-xs font-semibold text-brand-800">
              <span className="inline-flex items-center gap-1.5"><BadgeCheck className="size-4" /> Verified sellers</span>
              <span className="inline-flex items-center gap-1.5"><Leaf className="size-4" /> Pre-owned finds</span>
            </div>
          </motion.div>
        </div>
      </section>

      {/* Categories */}
      <section className="page-wrap py-12">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-widest text-brand-600">Shop by category</p>
            <h2 className="mt-1 text-2xl font-extrabold tracking-tight text-brand-950">Find your next treasure</h2>
          </div>
          <Link href="/categories" className="link-green inline-flex items-center gap-1 text-sm font-semibold">
            All categories <ArrowRight className="size-4" />
          </Link>
        </div>

        {categories.error ? (
          <ErrorState message={categories.error} onRetry={categories.reload} />
        ) : categories.loading ? (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-8">
            {Array.from({ length: 8 }).map((_, index) => (
              <div key={index} className="surface h-28 animate-pulse bg-brand-50" />
            ))}
          </div>
        ) : categoryList.length === 0 ? (
          <EmptyState title="Categories are on the way" description="Check back shortly as we stock the marketplace." />
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-8">
            {categoryList.map((category, index) => (
              <Link
                key={category.id}
                href={`/listings?category=${encodeURIComponent(category.slug)}`}
                className="surface group flex flex-col items-center gap-2 p-4 text-center transition hover:-translate-y-0.5 hover:border-brand-300 hover:shadow-lift"
              >
                <span className="flex size-12 items-center justify-center rounded-2xl bg-gradient-to-br from-brand-50 to-emerald-100 text-2xl transition group-hover:from-brand-100">
                  {categoryEmojis[category.slug] ?? fallbackEmojis[index % fallbackEmojis.length]}
                </span>
                <span className="text-sm font-bold leading-tight text-brand-950">{category.name}</span>
                <span className="text-[11px] text-slate-500">{category.listingCount} listings</span>
              </Link>
            ))}
          </div>
        )}
      </section>

      {/* Featured */}
      <section className="border-y border-brand-100 bg-white/70 py-12">
        <div className="page-wrap">
          <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-widest text-brand-600">
                <TrendingUp className="size-3.5" /> Featured picks
              </p>
              <h2 className="mt-1 text-2xl font-extrabold tracking-tight text-brand-950">Hand-picked by Bechedaw</h2>
            </div>
            <Link href="/listings?featured=true" className="link-green inline-flex items-center gap-1 text-sm font-semibold">
              See all featured <ArrowRight className="size-4" />
            </Link>
          </div>
          {featured.error ? (
            <ErrorState message={featured.error} onRetry={featured.reload} />
          ) : featured.loading ? (
            <CardGridSkeleton count={4} />
          ) : featuredItems.length === 0 ? (
            <EmptyState
              icon={<Sparkles className="size-6" />}
              title="No featured listings yet"
              description="Our team is curating standout finds. In the meantime, browse the latest arrivals below."
              action={
                <Link href="/listings" className={buttonClasses('primary', 'sm')}>
                  Browse all listings
                </Link>
              }
            />
          ) : (
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {featuredItems.map((listing) => (
                <ListingCard key={listing.id} listing={listing} />
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Fresh listings */}
      <section className="page-wrap py-12">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-widest text-brand-600">Fresh arrivals</p>
            <h2 className="mt-1 text-2xl font-extrabold tracking-tight text-brand-950">Recently listed near you</h2>
          </div>
          <Link href="/listings?sort=newest" className="link-green inline-flex items-center gap-1 text-sm font-semibold">
            View all listings <ArrowRight className="size-4" />
          </Link>
        </div>
        {fresh.error ? (
          <ErrorState message={fresh.error} onRetry={fresh.reload} />
        ) : fresh.loading ? (
          <CardGridSkeleton count={8} />
        ) : freshItems.length === 0 ? (
          <EmptyState
            title="The marketplace is warming up"
            description="No approved listings have been published yet. Be the first to list something!"
            action={
              <Link href="/sign-up?role=seller" className={buttonClasses('primary', 'sm')}>
                Become a seller
              </Link>
            }
          />
        ) : (
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {freshItems.map((listing) => (
              <ListingCard key={listing.id} listing={listing} />
            ))}
          </div>
        )}
      </section>

      {/* How it works */}
      <section className="border-y border-brand-100 bg-gradient-to-b from-brand-50 to-white py-14">
        <div className="page-wrap">
          <div className="mx-auto max-w-2xl text-center">
            <p className="text-xs font-bold uppercase tracking-widest text-brand-600">How Bechedaw works</p>
            <h2 className="mt-2 text-2xl font-extrabold tracking-tight text-brand-950 sm:text-3xl">
              Simple, safe and community-powered
            </h2>
          </div>
          <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {[
              {
                step: '01',
                title: 'Create an account',
                body: 'Register as a buyer or apply for seller approval to list your own pre-owned goods.',
                icon: <BadgeCheck className="size-5" />,
              },
              {
                step: '02',
                title: 'Browse or list',
                body: 'Find approved listings by category, condition, location or price, or submit a listing for review.',
                icon: <Search className="size-5" />,
              },
              {
                step: '03',
                title: 'Checkout securely',
                body: 'Pay via Stripe or SSLCommerz. Orders are tracked from confirmation through delivery with status updates.',
                icon: <ShieldCheck className="size-5" />,
              },
              {
                step: '04',
                title: 'Receive & review',
                body: 'Get your item delivered at home. Once delivered, leave a review to help the community shop with confidence.',
                icon: <HeartHandshake className="size-5" />,
              },
            ].map((item) => (
              <div key={item.step} className="surface relative p-6">
                <span className="absolute right-5 top-5 text-3xl font-extrabold text-brand-100">{item.step}</span>
                <div className="mb-4 flex size-11 items-center justify-center rounded-xl bg-brand-100 text-brand-700">
                  {item.icon}
                </div>
                <h3 className="text-base font-bold text-brand-950">{item.title}</h3>
                <p className="mt-2 text-sm leading-6 text-slate-600">{item.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* AI assistant + seller CTA */}
      <section className="page-wrap grid gap-5 py-12 lg:grid-cols-2">
        <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-brand-800 via-brand-700 to-emerald-700 p-8 text-white shadow-lift">
          <div className="pointer-events-none absolute -right-10 -top-10 size-48 rounded-full bg-white/10 blur-2xl" />
          <Sparkles className="size-8 text-brand-200" />
          <h2 className="mt-4 text-2xl font-extrabold tracking-tight">Not sure what to search for?</h2>
          <p className="mt-2 max-w-md text-sm leading-6 text-brand-50/90">
            Tell our AI shopping assistant your budget, category and location. It searches live
            Bechedaw listings and replies with real recommendations.
          </p>
          <Link href="/assistant" className={buttonClasses('secondary', 'md', 'mt-6')}>
            Chat with the assistant <ArrowRight className="size-4" />
          </Link>
        </div>

        <div className="surface flex flex-col justify-between gap-5 p-8">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full bg-brand-50 px-3 py-1 text-xs font-bold text-brand-700">
              <Store className="size-3.5" /> For sellers
            </span>
            <h2 className="mt-4 text-2xl font-extrabold tracking-tight text-brand-950">
              Turn unused items into extra taka
            </h2>
            <p className="mt-2 max-w-md text-sm leading-6 text-slate-600">
              Apply once to become a verified seller, then list items with photos, set your stock
              and manage orders from a dedicated seller dashboard.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link href="/sign-up?role=seller" className={buttonClasses('primary', 'md')}>
              Apply as a seller
            </Link>
            <Link href="/dashboard/seller/apply" className={buttonClasses('outline', 'md')}>
              Track application
            </Link>
          </div>
        </div>
      </section>

      {/* Testimonials */}
      {(testimonials.data?.items.length ?? 0) > 0 ? (
        <section className="border-t border-brand-100 bg-white/70 py-12">
          <div className="page-wrap">
            <div className="mb-6 text-center">
              <p className="text-xs font-bold uppercase tracking-widest text-brand-600">Community love</p>
              <h2 className="mt-1 text-2xl font-extrabold tracking-tight text-brand-950">
                What buyers are saying
              </h2>
            </div>
            <div className="grid gap-5 md:grid-cols-3">
              {(testimonials.data?.items ?? []).map((review) => (
                <figure key={review.id} className="surface p-5">
                  <StarRating value={review.rating} size="sm" />
                  <blockquote className="mt-3 line-clamp-4 text-sm leading-6 text-slate-700">
                    “{review.comment}”
                  </blockquote>
                  <figcaption className="mt-4 text-xs font-semibold text-brand-800">
                    {refName(review.reviewer, 'Verified buyer')}
                    {typeof review.listing === 'object' && review.listing?.title ? (
                      <span className="font-normal text-slate-500"> · {review.listing.title}</span>
                    ) : null}
                  </figcaption>
                </figure>
              ))}
            </div>
          </div>
        </section>
      ) : null}

      {/* Seller band */}
      <section className="page-wrap pb-14">
        <div className="grid gap-4 rounded-2xl border border-brand-100 bg-brand-50/70 p-6 sm:grid-cols-3">
          {[
            { label: 'Lowest listing price', value: stats.data?.stats.minPrice != null ? formatBdt(stats.data.stats.minPrice) : '—' },
            { label: 'Highest listing price', value: stats.data?.stats.maxPrice != null ? formatBdt(stats.data.stats.maxPrice) : '—' },
            { label: 'Delivery', value: '৳60 Dhaka · ৳120 outside' },
          ].map((item) => (
            <div key={item.label} className="text-center sm:text-left">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">{item.label}</p>
              <p className="mt-1 text-lg font-extrabold text-brand-900">{item.value}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
