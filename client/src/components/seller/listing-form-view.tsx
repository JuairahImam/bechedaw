'use client';

import {
  ArrowLeft,
  ImagePlus,
  Loader2,
  MapPin,
  Save,
  Trash2,
  Upload,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type FormEvent } from 'react';

import { useToast } from '@/components/providers/toast-provider';
import { Button, buttonClasses } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Alert, ErrorState, LoadingBlock } from '@/components/ui/feedback';
import { Field, Input, Select, Textarea } from '@/components/ui/form';
import { apiFetch } from '@/lib/api';
import { bdtToPaisa, conditionOptions, conditionLabels, DIVISIONS, errorMessage, paisaToBdtInput } from '@/lib/format';
import { useApiData } from '@/lib/hooks';
import { sortedImages } from '@/lib/listing';
import type { Category, Listing, ListingCondition } from '@/lib/types';
import { isUploadNotConfigured, uploadFile } from '@/lib/upload';

interface ImageDraft {
  url: string;
  publicId?: string;
  alt?: string;
}

export function ListingFormView({ listingId }: { listingId?: string }) {
  const isEdit = Boolean(listingId);
  const router = useRouter();
  const { success } = useToast();

  const categoriesState = useApiData<{ categories: Category[] }>('/api/v1/categories');
  const listingState = useApiData<{ listing: Listing }>(
    isEdit && listingId ? `/api/v1/listings/my/${listingId}` : null,
  );

  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('');
  const [condition, setCondition] = useState<ListingCondition>('GOOD');
  const [price, setPrice] = useState('');
  const [originalPrice, setOriginalPrice] = useState('');
  const [stockQuantity, setStockQuantity] = useState('1');
  const [description, setDescription] = useState('');
  const [isAvailable, setIsAvailable] = useState(true);
  const [division, setDivision] = useState('Dhaka');
  const [district, setDistrict] = useState('');
  const [area, setArea] = useState('');
  const [address, setAddress] = useState('');
  const [images, setImages] = useState<ImageDraft[]>([]);
  const [imageUrl, setImageUrl] = useState('');
  const [imageError, setImageError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const initialized = useRef(false);

  const existing = listingState.data?.listing;

  useEffect(() => {
    if (!isEdit || !existing || initialized.current) return;
    initialized.current = true;
    setTitle(existing.title);
    setCategory(typeof existing.category === 'object' ? existing.category.id : existing.category);
    setCondition(existing.condition);
    setPrice(paisaToBdtInput(existing.price));
    setOriginalPrice(paisaToBdtInput(existing.originalPrice));
    setStockQuantity(String(existing.stockQuantity ?? 1));
    setDescription(existing.description);
    setIsAvailable(existing.isAvailable);
    setDivision(existing.location?.division || 'Dhaka');
    setDistrict(existing.location?.district ?? '');
    setArea(existing.location?.area ?? '');
    setAddress(existing.location?.address ?? '');
    setImages(
      sortedImages(existing).map((image) => ({
        url: image.url,
        ...(image.publicId ? { publicId: image.publicId } : {}),
        ...(image.alt ? { alt: image.alt } : {}),
      })),
    );
  }, [isEdit, existing]);

  if (isEdit && listingState.loading && !existing) {
    return <LoadingBlock label="Loading listing…" className="py-20" />;
  }
  if (isEdit && (listingState.error || !existing)) {
    return (
      <div className="space-y-4">
        <ErrorState
          message={listingState.error ?? 'Listing not found'}
          onRetry={listingState.reload}
        />
        <Link href="/dashboard/seller/listings" className={buttonClasses('outline', 'sm')}>
          <ArrowLeft className="size-4" /> Back to my listings
        </Link>
      </div>
    );
  }

  const addImageUrl = () => {
    setImageError(null);
    const value = imageUrl.trim();
    if (!/^https?:\/\/\S+$/i.test(value)) {
      setImageError('Enter a valid image URL starting with http:// or https://');
      return;
    }
    if (value.length > 2048) {
      setImageError('Image URL must be 2048 characters or fewer.');
      return;
    }
    setImages((list) => [...list, { url: value }]);
    setImageUrl('');
  };

  const onImageFile = async (file: File | null) => {
    if (!file) return;
    setImageError(null);
    setUploading(true);
    try {
      const upload = await uploadFile(file, 'image');
      setImages((list) => [
        ...list,
        { url: upload.url, ...(upload.publicId ? { publicId: upload.publicId } : {}) },
      ]);
      success('Image uploaded.');
    } catch (err) {
      if (isUploadNotConfigured(err)) {
        setImageError(
          'Image uploads are not configured on the server yet. Add images by pasting an http(s) URL instead.',
        );
      } else {
        setImageError(errorMessage(err));
      }
    } finally {
      setUploading(false);
    }
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);

    if (title.trim().length < 5 || title.trim().length > 150) {
      setError('Title must be between 5 and 150 characters.');
      return;
    }
    if (description.trim().length < 10 || description.trim().length > 5000) {
      setError('Description must be between 10 and 5000 characters.');
      return;
    }
    if (!category) {
      setError('Please choose a category.');
      return;
    }
    const priceNumber = Number(price);
    if (!Number.isFinite(priceNumber) || priceNumber <= 0) {
      setError('Price must be a positive amount in BDT.');
      return;
    }
    const pricePaisa = bdtToPaisa(priceNumber);
    let originalPaisa: number | null = null;
    if (originalPrice.trim()) {
      const originalNumber = Number(originalPrice);
      if (!Number.isFinite(originalNumber) || originalNumber <= 0) {
        setError('Original price must be a positive amount in BDT.');
        return;
      }
      originalPaisa = bdtToPaisa(originalNumber);
      if (originalPaisa < pricePaisa) {
        setError('Original price must be greater than or equal to the selling price.');
        return;
      }
    }
    const stockNumber = Number(stockQuantity);
    const minStock = isEdit ? 0 : 1;
    if (!Number.isInteger(stockNumber) || stockNumber < minStock || stockNumber > 100000) {
      setError(`Stock quantity must be a whole number of at least ${minStock}.`);
      return;
    }
    if (images.length === 0) {
      setError('Add at least one image (upload a file or paste an image URL).');
      return;
    }
    if (!division || !district.trim() || !area.trim()) {
      setError('Division, district and area are required for the item location.');
      return;
    }

    const payload: Record<string, unknown> = {
      title: title.trim(),
      description: description.trim(),
      category,
      price: pricePaisa,
      condition,
      images: images.map((image, index) => ({
        url: image.url,
        ...(image.publicId ? { publicId: image.publicId } : {}),
        ...(image.alt ? { alt: image.alt } : {}),
        sortOrder: index,
      })),
      location: {
        division,
        district: district.trim(),
        area: area.trim(),
        ...(address.trim() ? { address: address.trim() } : {}),
      },
      isAvailable,
      stockQuantity: stockNumber,
    };

    if (originalPaisa !== null) payload.originalPrice = originalPaisa;
    else if (isEdit) payload.originalPrice = null;

    setSubmitting(true);
    try {
      if (isEdit && listingId) {
        await apiFetch(`/api/v1/listings/${listingId}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
        success('Listing updated. Significant changes are re-checked by moderation.');
      } else {
        await apiFetch('/api/v1/listings', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        success('Listing submitted for admin review.');
      }
      router.push('/dashboard/seller/listings');
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const categories = categoriesState.data?.categories ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link
            href="/dashboard/seller/listings"
            className="inline-flex items-center gap-1 text-xs font-semibold text-brand-700 hover:underline"
          >
            <ArrowLeft className="size-3.5" /> Back to my listings
          </Link>
          <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-brand-950">
            {isEdit ? 'Edit listing' : 'Create a new listing'}
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            {isEdit
              ? 'Update the details below. Editing an approved listing sends it back for a quick review.'
              : 'New listings are reviewed by an admin before appearing publicly in the marketplace.'}
          </p>
        </div>
      </div>

      {isEdit && existing?.status === 'ARCHIVED' ? (
        <Alert tone="warning">
          This listing is archived and hidden from the marketplace. Editing won&apos;t republish it —
          create a new listing to sell this item again.
        </Alert>
      ) : null}

      {error ? (
        <Alert tone="error">{error}</Alert>
      ) : null}

      <form onSubmit={submit} className="space-y-6" noValidate>
        <Card className="p-5 sm:p-6">
          <h2 className="text-base font-bold text-brand-950">Item details</h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <Field label="Title" htmlFor="listing-title" required className="sm:col-span-2" hint="5–150 characters">
              <Input
                id="listing-title"
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                placeholder="e.g. Trek FX 2 Hybrid Bicycle — excellent condition"
                maxLength={150}
                required
              />
            </Field>

            <Field label="Category" htmlFor="listing-category" required>
              <Select
                id="listing-category"
                value={category}
                onChange={(event) => setCategory(event.target.value)}
                required
              >
                <option value="">{categoriesState.loading ? 'Loading categories…' : 'Select category'}</option>
                {categories.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </Select>
              {categoriesState.error ? (
                <p className="mt-1 text-xs text-rose-600">{categoriesState.error}</p>
              ) : null}
            </Field>

            <Field label="Condition" htmlFor="listing-condition" required>
              <Select
                id="listing-condition"
                value={condition}
                onChange={(event) => setCondition(event.target.value as ListingCondition)}
              >
                {conditionOptions.map((value) => (
                  <option key={value} value={value}>
                    {conditionLabels[value]}
                  </option>
                ))}
              </Select>
            </Field>

            <Field label="Selling price (৳)" htmlFor="listing-price" required>
              <Input
                id="listing-price"
                type="number"
                min={1}
                step="0.01"
                inputMode="decimal"
                value={price}
                onChange={(event) => setPrice(event.target.value)}
                placeholder="e.g. 14500"
                required
              />
            </Field>

            <Field
              label="Original price (৳)"
              htmlFor="listing-original"
              hint="Optional — shown struck through to highlight savings."
            >
              <Input
                id="listing-original"
                type="number"
                min={0}
                step="0.01"
                inputMode="decimal"
                value={originalPrice}
                onChange={(event) => setOriginalPrice(event.target.value)}
                placeholder="e.g. 22000"
              />
            </Field>

            <Field
              label="Stock quantity"
              htmlFor="listing-stock"
              required
              hint={isEdit ? '0 marks the item as out of stock.' : 'How many units are available?'}
            >
              <Input
                id="listing-stock"
                type="number"
                min={isEdit ? 0 : 1}
                step={1}
                inputMode="numeric"
                value={stockQuantity}
                onChange={(event) => setStockQuantity(event.target.value)}
                required
              />
            </Field>

            <label className="flex cursor-pointer items-center gap-2.5 self-end rounded-xl border border-brand-100 bg-brand-50/60 px-3.5 py-3 text-sm font-medium text-brand-900">
              <input
                type="checkbox"
                checked={isAvailable}
                onChange={(event) => setIsAvailable(event.target.checked)}
                className="size-4 accent-brand-600"
              />
              Available for purchase
            </label>

            <Field
              label="Description"
              htmlFor="listing-description"
              required
              className="sm:col-span-2"
              hint={`${description.trim().length}/5000 — include age, usage, defects and accessories (10–5000 characters).`}
            >
              <Textarea
                id="listing-description"
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                rows={6}
                maxLength={5000}
                placeholder="Describe the item, its condition, what's included and why you're selling it."
                required
              />
            </Field>
          </div>
        </Card>

        <Card className="p-5 sm:p-6">
          <h2 className="flex items-center gap-2 text-base font-bold text-brand-950">
            <ImagePlus className="size-4.5 text-brand-600" /> Photos ({images.length})
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            Add up to 20 photos. Upload files (JPEG, PNG, WebP, GIF; max 5 MB) or paste image URLs.
            The first image is the cover.
          </p>

          {imageError ? (
            <Alert tone="warning" className="mt-4">
              {imageError}
            </Alert>
          ) : null}

          <div className="mt-4 flex flex-col gap-2 sm:flex-row">
            <div className="relative flex-1">
              <Input
                value={imageUrl}
                onChange={(event) => setImageUrl(event.target.value)}
                placeholder="https://example.com/photo.jpg"
                aria-label="Image URL"
              />
            </div>
            <Button type="button" variant="outline" onClick={addImageUrl}>
              Add image URL
            </Button>
            <label
              className={buttonClasses(
                'secondary',
                'md',
                `cursor-pointer shrink-0${uploading ? ' pointer-events-none opacity-60' : ''}`,
              )}
            >
              {uploading ? <Loader2 className="size-4 animate-spin" /> : <Upload className="size-4" />}
              {uploading ? 'Uploading…' : 'Upload photo'}
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif"
                className="sr-only"
                onChange={(event) => {
                  const file = event.target.files?.[0] ?? null;
                  event.target.value = '';
                  void onImageFile(file);
                }}
              />
            </label>
          </div>

          {images.length > 0 ? (
            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
              {images.map((image, index) => (
                <div
                  key={`${image.url}-${index}`}
                  className="group relative aspect-[4/3] overflow-hidden rounded-xl border border-brand-100 bg-brand-50"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={image.url} alt={image.alt ?? `Listing image ${index + 1}`} className="size-full object-cover" />
                  {index === 0 ? (
                    <span className="absolute left-2 top-2 rounded-full bg-brand-700 px-2 py-0.5 text-[10px] font-bold text-white">
                      Cover
                    </span>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => setImages((list) => list.filter((_, i) => i !== index))}
                    className="absolute right-2 top-2 inline-flex size-7 items-center justify-center rounded-full bg-white/90 text-rose-600 shadow-sm transition hover:bg-rose-50"
                    aria-label={`Remove image ${index + 1}`}
                  >
                    <Trash2 className="size-3.5" />
                  </button>
                  {index > 0 ? (
                    <button
                      type="button"
                      onClick={() =>
                        setImages((list) => {
                          const next = [...list];
                          const [picked] = next.splice(index, 1);
                          next.unshift(picked);
                          return next;
                        })
                      }
                      className="absolute bottom-2 left-2 rounded-md bg-white/90 px-2 py-0.5 text-[10px] font-bold text-brand-800 shadow-sm transition hover:bg-white"
                    >
                      Make cover
                    </button>
                  ) : null}
                </div>
              ))}
            </div>
          ) : (
            <div className="mt-4 rounded-xl border border-dashed border-brand-200 bg-brand-50/50 px-4 py-8 text-center text-sm text-slate-500">
              No photos added yet. Listings with clear photos sell faster!
            </div>
          )}
        </Card>

        <Card className="p-5 sm:p-6">
          <h2 className="flex items-center gap-2 text-base font-bold text-brand-950">
            <MapPin className="size-4.5 text-brand-600" /> Item location
          </h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <Field label="Division" htmlFor="listing-division" required>
              <Select
                id="listing-division"
                value={division}
                onChange={(event) => setDivision(event.target.value)}
                required
              >
                {DIVISIONS.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="District" htmlFor="listing-district" required>
              <Input
                id="listing-district"
                value={district}
                onChange={(event) => setDistrict(event.target.value)}
                placeholder="e.g. Dhaka"
                maxLength={100}
                required
              />
            </Field>
            <Field label="Area / thana" htmlFor="listing-area" required>
              <Input
                id="listing-area"
                value={area}
                onChange={(event) => setArea(event.target.value)}
                placeholder="e.g. Dhanmondi"
                maxLength={150}
                required
              />
            </Field>
            <Field label="Street address (optional)" htmlFor="listing-address">
              <Input
                id="listing-address"
                value={address}
                onChange={(event) => setAddress(event.target.value)}
                placeholder="Kept private — shared only for logistics"
                maxLength={300}
              />
            </Field>
          </div>
        </Card>

        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" size="lg" loading={submitting}>
            <Save className="size-4" />
            {isEdit ? 'Save changes' : 'Submit listing for review'}
          </Button>
          <Link href="/dashboard/seller/listings" className={buttonClasses('ghost', 'md')}>
            Cancel
          </Link>
        </div>
      </form>
    </div>
  );
}
