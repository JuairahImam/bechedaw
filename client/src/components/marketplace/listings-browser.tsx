'use client';

import { Filter, RotateCcw, Search, SlidersHorizontal, X } from 'lucide-react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useState, type FormEvent } from 'react';

import { ListingCard } from '@/components/marketplace/listing-card';
import { Button, buttonClasses } from '@/components/ui/button';
import { Badge } from '@/components/ui/card';
import { CardGridSkeleton, EmptyState, ErrorState } from '@/components/ui/feedback';
import { Field, Input, Select } from '@/components/ui/form';
import { Pagination } from '@/components/ui/pagination';
import { bdtToPaisa, conditionOptions, conditionLabels, DIVISIONS, totalPagesOf } from '@/lib/format';
import { useApiData } from '@/lib/hooks';
import type { Category, Listing, ListingCondition, Pagination as PaginationMeta } from '@/lib/types';

const SORT_OPTIONS = [
  { value: 'newest', label: 'Newest first' },
  { value: 'price_asc', label: 'Price: low to high' },
  { value: 'price_desc', label: 'Price: high to low' },
  { value: 'popular', label: 'Most popular' },
  { value: 'oldest', label: 'Oldest first' },
];

interface FiltersPanelProps {
  categories: Category[];
  initial: {
    category: string;
    condition: string;
    division: string;
    district: string;
    area: string;
    minPrice: string;
    maxPrice: string;
    featured: boolean;
  };
  onApply: (values: {
    category?: string;
    condition?: string;
    division?: string;
    district?: string;
    area?: string;
    minPrice?: string;
    maxPrice?: string;
    featured?: string;
  }) => void;
  onReset: () => void;
}

function FiltersPanel({ categories, initial, onApply, onReset }: FiltersPanelProps) {
  const [category, setCategory] = useState(initial.category);
  const [condition, setCondition] = useState(initial.condition);
  const [division, setDivision] = useState(initial.division);
  const [district, setDistrict] = useState(initial.district);
  const [area, setArea] = useState(initial.area);
  const [priceError, setPriceError] = useState('');
  const [minPrice, setMinPrice] = useState(initial.minPrice);
  const [maxPrice, setMaxPrice] = useState(initial.maxPrice);
  const [featured, setFeatured] = useState(initial.featured);

  const apply = (event: FormEvent) => {
    event.preventDefault();
    if (minPrice && maxPrice && Number(minPrice) > Number(maxPrice)) {
      setPriceError('Maximum price must be at least the minimum price.');
      return;
    }
    setPriceError('');
    onApply({
      category: category || undefined,
      condition: condition || undefined,
      division: division || undefined,
      district: district.trim() || undefined,
      area: area.trim() || undefined,
      minPrice: minPrice.trim() || undefined,
      maxPrice: maxPrice.trim() || undefined,
      featured: featured ? 'true' : undefined,
    });
  };

  return (
    <form onSubmit={apply} className="surface space-y-4 p-5">
      <div className="flex items-center justify-between">
        <h2 className="flex items-center gap-2 text-sm font-bold text-brand-950">
          <SlidersHorizontal className="size-4 text-brand-600" /> Refine results
        </h2>
        <button
          type="button"
          onClick={onReset}
          className="inline-flex items-center gap-1 text-xs font-semibold text-brand-700 hover:underline"
        >
          <RotateCcw className="size-3" /> Reset
        </button>
      </div>

      <Field label="Category" htmlFor="filter-category">
        <Select
          id="filter-category"
          value={category}
          onChange={(event) => setCategory(event.target.value)}
        >
          <option value="">All categories</option>
          {categories.map((item) => (
            <option key={item.id} value={item.slug}>
              {item.name}
            </option>
          ))}
        </Select>
      </Field>

      <Field label="Condition" htmlFor="filter-condition">
        <Select
          id="filter-condition"
          value={condition}
          onChange={(event) => setCondition(event.target.value)}
        >
          <option value="">Any condition</option>
          {conditionOptions.map((value) => (
            <option key={value} value={value}>
              {conditionLabels[value]}
            </option>
          ))}
        </Select>
      </Field>

      <Field label="Location (division)" htmlFor="filter-division">
        <Select
          id="filter-division"
          value={division}
          onChange={(event) => setDivision(event.target.value)}
        >
          <option value="">All of Bangladesh</option>
          {DIVISIONS.map((name) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
        </Select>
      </Field>

      <Field label="District" htmlFor="filter-district">
        <Input id="filter-district" value={district} maxLength={100} placeholder="Any district" onChange={(event) => setDistrict(event.target.value)} />
      </Field>
      <Field label="Area" htmlFor="filter-area">
        <Input id="filter-area" value={area} maxLength={150} placeholder="Any area" onChange={(event) => setArea(event.target.value)} />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Min price (৳)" htmlFor="filter-min">
          <Input
            id="filter-min"
            type="number"
            min={0}
            step={1}
            inputMode="numeric"
            placeholder="0"
            value={minPrice}
            onChange={(event) => setMinPrice(event.target.value)}
          />
        </Field>
        <Field label="Max price (৳)" htmlFor="filter-max">
          <Input
            id="filter-max"
            type="number"
            min={0}
            step={1}
            inputMode="numeric"
            placeholder="Any"
            value={maxPrice}
            onChange={(event) => setMaxPrice(event.target.value)}
          />
        </Field>
      </div>

      {priceError ? <p role="alert" className="text-sm text-rose-600">{priceError}</p> : null}
      <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-brand-100 bg-brand-50/60 px-3 py-2.5 text-sm font-medium text-brand-900">
        <input
          type="checkbox"
          checked={featured}
          onChange={(event) => setFeatured(event.target.checked)}
          className="size-4 accent-brand-600"
        />
        Featured listings only
      </label>

      <Button type="submit" className="w-full">
        <Filter className="size-4" /> Apply filters
      </Button>
    </form>
  );
}

export function ListingsBrowser() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [searchInput, setSearchInput] = useState(searchParams.get('search') ?? '');
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  const search = searchParams.get('search') ?? '';
  const category = searchParams.get('category') ?? '';
  const condition = searchParams.get('condition') ?? '';
  const division = searchParams.get('division') ?? '';
  const district = searchParams.get('district') ?? '';
  const area = searchParams.get('area') ?? '';
  const minPrice = searchParams.get('minPrice') ?? '';
  const maxPrice = searchParams.get('maxPrice') ?? '';
  const sort = searchParams.get('sort') ?? 'newest';
  const featured = searchParams.get('featured') === 'true';
  const page = Math.max(1, Number(searchParams.get('page') ?? '1') || 1);

  const categories = useApiData<{ categories: Category[] }>('/api/v1/categories');

  const apiParams = new URLSearchParams();
  if (search) apiParams.set('search', search);
  if (category) apiParams.set('category', category);
  if (condition) apiParams.set('condition', condition);
  if (division) apiParams.set('division', division);
  if (district) apiParams.set('district', district);
  if (area) apiParams.set('area', area);
  if (minPrice && Number.isFinite(Number(minPrice))) {
    apiParams.set('minPrice', String(bdtToPaisa(minPrice)));
  }
  if (maxPrice && Number.isFinite(Number(maxPrice))) {
    apiParams.set('maxPrice', String(bdtToPaisa(maxPrice)));
  }
  if (featured) apiParams.set('featured', 'true');
  apiParams.set('sort', sort);
  apiParams.set('page', String(page));
  apiParams.set('limit', '12');

  const listings = useApiData<{ items: Listing[]; pagination: PaginationMeta }>(
    `/api/v1/listings?${apiParams.toString()}`,
  );

  const updateParams = (patch: Record<string, string | undefined>) => {
    const next = new URLSearchParams(searchParams.toString());
    Object.entries(patch).forEach(([key, value]) => {
      if (value === undefined || value === '') next.delete(key);
      else next.set(key, value);
    });
    if (!('page' in patch)) next.delete('page');
    const qs = next.toString();
    router.push(qs ? `/listings?${qs}` : '/listings');
  };

  const applyFilters = (values: {
    category?: string;
    condition?: string;
    division?: string;
    district?: string;
    area?: string;
    minPrice?: string;
    maxPrice?: string;
    featured?: string;
  }) => {
    updateParams(values);
    setMobileFiltersOpen(false);
  };

  const resetFilters = () => {
    const next = new URLSearchParams();
    if (search) next.set('search', search);
    if (sort !== 'newest') next.set('sort', sort);
    router.push(next.toString() ? `/listings?${next.toString()}` : '/listings');
  };

  const submitSearch = (event: FormEvent) => {
    event.preventDefault();
    updateParams({ search: searchInput.trim() || undefined });
  };

  const activeFilterCount = [category, condition, division, district, area, minPrice, maxPrice, featured ? 'true' : '']
    .filter(Boolean).length;
  const total = listings.data?.pagination.total ?? 0;
  const totalPages = totalPagesOf(listings.data?.pagination);
  const categoryList = categories.data?.categories ?? [];
  const hasActiveFilters = Boolean(search || activeFilterCount > 0);

  const filterInitial = { category, condition, division, district, area, minPrice, maxPrice, featured };

  const filterPanel = (
    <FiltersPanel
      key={`${category}|${condition}|${division}|${district}|${area}|${minPrice}|${maxPrice}|${featured}`}
      categories={categoryList}
      initial={filterInitial}
      onApply={applyFilters}
      onReset={resetFilters}
    />
  );

  const activeCategory = categoryList.find((item) => item.slug === category);

  return (
    <div>
      <section className="border-b border-brand-100 bg-gradient-to-br from-brand-50 via-white to-emerald-50">
        <div className="page-wrap py-9">
          <p className="text-xs font-bold uppercase tracking-widest text-brand-600">Marketplace</p>
          <h1 className="mt-1.5 text-3xl font-extrabold tracking-tight text-brand-950">
            {activeCategory ? activeCategory.name : 'Browse pre-owned finds'}
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm text-slate-600">
            Every listing is admin-moderated and sold by verified sellers across Bangladesh.
          </p>

          <form onSubmit={submitSearch} className="mt-5 flex max-w-2xl gap-2">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
              <input
                value={searchInput}
                onChange={(event) => setSearchInput(event.target.value)}
                placeholder="Search by title or description…"
                aria-label="Search listings"
                className="input-base h-11 pl-10"
              />
            </div>
            <Button type="submit" size="md" className="h-11 px-5">
              Search
            </Button>
          </form>
        </div>
      </section>

      <div className="page-wrap py-8">
        <div className="grid gap-6 lg:grid-cols-[270px_1fr]">
          <aside className="hidden lg:block">
            <div className="sticky top-28">{filterPanel}</div>
          </aside>

          <div className="min-w-0">
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-sm font-semibold text-brand-950">
                  {listings.loading ? 'Searching…' : `${total} listing${total === 1 ? '' : 's'} found`}
                </p>
                <div className="mt-1 flex flex-wrap items-center gap-1.5">
                  {search ? (
                    <FilterChip label={`“${search}”`} onClear={() => updateParams({ search: undefined })} />
                  ) : null}
                  {activeCategory ? (
                    <FilterChip
                      label={activeCategory.name}
                      onClear={() => updateParams({ category: undefined })}
                    />
                  ) : null}
                  {condition ? (
                    <FilterChip
                      label={conditionLabels[condition as ListingCondition] ?? condition}
                      onClear={() => updateParams({ condition: undefined })}
                    />
                  ) : null}
                  {division ? (
                    <FilterChip label={division} onClear={() => updateParams({ division: undefined })} />
                  ) : null}
                  {featured ? (
                    <FilterChip label="Featured" onClear={() => updateParams({ featured: undefined })} />
                  ) : null}
                  {minPrice || maxPrice ? (
                    <Badge tone="green">
                      ৳{minPrice || '0'} – {maxPrice ? `৳${maxPrice}` : 'any'}
                    </Badge>
                  ) : null}
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setMobileFiltersOpen((open) => !open)}
                  className={buttonClasses('outline', 'sm', 'lg:hidden')}
                >
                  <SlidersHorizontal className="size-3.5" /> Filters
                  {activeFilterCount > 0 ? (
                    <span className="ml-1 flex size-5 items-center justify-center rounded-full bg-brand-600 text-[10px] font-bold text-white">
                      {activeFilterCount}
                    </span>
                  ) : null}
                </button>
                <label htmlFor="sort-listings" className="sr-only">
                  Sort listings
                </label>
                <Select
                  id="sort-listings"
                  value={sort}
                  onChange={(event) => updateParams({ sort: event.target.value })}
                  className="h-9 w-44 py-1.5 text-xs"
                >
                  {SORT_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </Select>
              </div>
            </div>

            {mobileFiltersOpen ? (
              <div className="mb-5 lg:hidden">
                {categories.loading ? (
                  <div className="surface h-40 animate-pulse bg-brand-50" />
                ) : (
                  filterPanel
                )}
              </div>
            ) : null}

            {listings.error ? (
              <ErrorState message={listings.error} onRetry={listings.reload} />
            ) : listings.loading ? (
              <CardGridSkeleton count={6} />
            ) : (listings.data?.items.length ?? 0) === 0 ? (
              <EmptyState
                icon={<Search className="size-6" />}
                title="No listings match your filters"
                description={
                  hasActiveFilters
                    ? 'Try widening your price range, changing the category or clearing a few filters.'
                    : 'There are no approved listings yet. Check back soon or list something yourself.'
                }
                action={
                  hasActiveFilters ? (
                    <Button variant="outline" onClick={resetFilters}>
                      <RotateCcw className="size-4" /> Clear filters
                    </Button>
                  ) : (
                    <a href="/sign-up?role=seller" className={buttonClasses('primary', 'sm')}>
                      Become a seller
                    </a>
                  )
                }
              />
            ) : (
              <>
                <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
                  {(listings.data?.items ?? []).map((listing) => (
                    <ListingCard key={listing.id} listing={listing} />
                  ))}
                </div>
                <Pagination
                  page={page}
                  totalPages={totalPages}
                  onChange={(nextPage) => {
                    updateParams({ page: nextPage > 1 ? String(nextPage) : undefined });
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className="mt-9"
                />
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function FilterChip({ label, onClear }: { label: string; onClear: () => void }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-brand-200 bg-brand-50 px-2.5 py-0.5 text-[11px] font-semibold text-brand-800">
      {label}
      <button type="button" onClick={onClear} aria-label={`Remove ${label} filter`}>
        <X className="size-3" />
      </button>
    </span>
  );
}
