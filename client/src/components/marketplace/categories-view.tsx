'use client';

import { ArrowRight, FolderTree, Search } from 'lucide-react';
import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';

import { buttonClasses } from '@/components/ui/button';
import { EmptyState, ErrorState } from '@/components/ui/feedback';
import { useApiData } from '@/lib/hooks';
import type { Category } from '@/lib/types';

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
const fallbackEmojis = ['🌿', '📦', '✨', '🛍️', '🎁', '🧰', '🪴', '🎨', '🏠', '⚽'];

export function CategoriesView() {
  const router = useRouter();
  const [query, setQuery] = useState('');
  const categoriesState = useApiData<{ categories: Category[]; total: number }>('/api/v1/categories');

  const categories = categoriesState.data?.categories ?? [];
  const filtered = query.trim()
    ? categories.filter((category) =>
        category.name.toLowerCase().includes(query.trim().toLowerCase()),
      )
    : categories;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const trimmed = query.trim();
    if (trimmed) router.push(`/listings?search=${encodeURIComponent(trimmed)}`);
  };

  return (
    <div>
      <section className="border-b border-brand-100 bg-gradient-to-br from-brand-50 via-white to-emerald-50">
        <div className="page-wrap py-12">
          <p className="text-xs font-bold uppercase tracking-widest text-brand-600">Categories</p>
          <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-brand-950 sm:text-4xl">
            Explore the marketplace by category
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">
            From electronics and furniture to books, fashion and bicycles — find exactly what you
            need or discover something unexpected.
          </p>
          <form onSubmit={submit} className="mt-6 flex max-w-xl gap-2">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Filter categories…"
                className="input-base h-11 pl-10"
                aria-label="Filter categories"
              />
            </div>
            <button type="submit" className={buttonClasses('primary', 'md', 'h-11 px-5')}>
              Search listings
            </button>
          </form>
        </div>
      </section>

      <div className="page-wrap py-10">
        {categoriesState.error ? (
          <ErrorState message={categoriesState.error} onRetry={categoriesState.reload} />
        ) : categoriesState.loading ? (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {Array.from({ length: 8 }).map((_, index) => (
              <div key={index} className="surface h-44 animate-pulse bg-brand-50" />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={<FolderTree className="size-6" />}
            title={query.trim() ? 'No categories match your search' : 'No categories yet'}
            description={
              query.trim()
                ? 'Try a different keyword or search all listings directly.'
                : 'Categories will appear here once the admin team creates them.'
            }
            action={
              <Link href="/listings" className={buttonClasses('primary', 'sm')}>
                Browse all listings
              </Link>
            }
          />
        ) : (
          <>
            <p className="mb-5 text-sm font-medium text-slate-500">
              Showing {filtered.length} categor{filtered.length === 1 ? 'y' : 'ies'}
            </p>
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {filtered.map((category, index) => (
                <Link
                  key={category.id}
                  href={`/listings?category=${encodeURIComponent(category.slug)}`}
                  className="surface group flex flex-col p-5 transition hover:-translate-y-0.5 hover:border-brand-300 hover:shadow-lift"
                >
                  <div className="flex items-start justify-between">
                    <span className="flex size-14 items-center justify-center rounded-2xl bg-gradient-to-br from-brand-50 to-emerald-100 text-3xl">
                      {categoryEmojis[category.slug] ?? fallbackEmojis[index % fallbackEmojis.length]}
                    </span>
                    <span className="rounded-full bg-brand-50 px-2.5 py-1 text-[11px] font-bold text-brand-700">
                      {category.listingCount} listings
                    </span>
                  </div>
                  <h2 className="mt-4 text-lg font-extrabold text-brand-950 group-hover:text-brand-700">
                    {category.name}
                  </h2>
                  <p className="mt-1.5 line-clamp-2 flex-1 text-sm leading-6 text-slate-600">
                    {category.description || `Explore pre-owned ${category.name.toLowerCase()} deals.`}
                  </p>
                  <span className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-brand-700">
                    Browse {category.name} <ArrowRight className="size-4 transition group-hover:translate-x-0.5" />
                  </span>
                </Link>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
