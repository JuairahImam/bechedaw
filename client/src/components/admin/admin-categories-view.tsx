'use client';

import {
  FolderTree,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react';
import { useState, type FormEvent } from 'react';

import { useToast } from '@/components/providers/toast-provider';
import { Button } from '@/components/ui/button';
import { Badge, Card } from '@/components/ui/card';
import { Alert, EmptyState, ErrorState, LoadingBlock } from '@/components/ui/feedback';
import { Field, Input, Select, Textarea } from '@/components/ui/form';
import { Modal } from '@/components/ui/modal';
import { apiFetch } from '@/lib/api';
import { errorMessage, formatDate } from '@/lib/format';
import { useApiData } from '@/lib/hooks';
import type { Category } from '@/lib/types';

interface CategoryFormState {
  id: string | null;
  name: string;
  slug: string;
  description: string;
  image: string;
  parentCategory: string;
  sortOrder: string;
  isActive: boolean;
}

const EMPTY_FORM: CategoryFormState = {
  id: null,
  name: '',
  slug: '',
  description: '',
  image: '',
  parentCategory: '',
  sortOrder: '0',
  isActive: true,
};

const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function AdminCategoriesView() {
  const { success, error: toastError } = useToast();
  const state = useApiData<{ categories: Category[] }>('/api/v1/admin/categories');

  const [form, setForm] = useState<CategoryFormState | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState<Category | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  const categories = state.data?.categories ?? [];

  const openCreate = () => {
    setFormError(null);
    setForm({ ...EMPTY_FORM });
  };

  const openEdit = (category: Category) => {
    setFormError(null);
    setForm({
      id: category.id,
      name: category.name,
      slug: category.slug,
      description: category.description ?? '',
      image: category.image ?? '',
      parentCategory: category.parentCategory ?? '',
      sortOrder: String(category.sortOrder ?? 0),
      isActive: category.isActive,
    });
  };

  const updateForm = <K extends keyof CategoryFormState>(key: K, value: CategoryFormState[K]) => {
    setForm((current) => (current ? { ...current, [key]: value } : current));
  };

  const submitForm = async (event: FormEvent) => {
    event.preventDefault();
    if (!form) return;
    setFormError(null);

    const name = form.name.trim();
    const slug = form.slug.trim().toLowerCase();
    const description = form.description.trim();
    const image = form.image.trim();
    const sortOrderNumber = Number(form.sortOrder);

    if (name.length < 2 || name.length > 100) {
      setFormError('Name must be between 2 and 100 characters.');
      return;
    }
    if (slug && !SLUG_PATTERN.test(slug)) {
      setFormError('Slug may only contain lowercase letters, numbers and single hyphens.');
      return;
    }
    if (description.length > 500) {
      setFormError('Description must be 500 characters or fewer.');
      return;
    }
    if (image && !/^https?:\/\/\S+$/i.test(image)) {
      setFormError('Image must be a valid http(s) URL.');
      return;
    }
    if (!Number.isInteger(sortOrderNumber) || sortOrderNumber < 0 || sortOrderNumber > 100000) {
      setFormError('Sort order must be a whole number between 0 and 100000.');
      return;
    }
    if (form.id && form.parentCategory === form.id) {
      setFormError('A category cannot be its own parent.');
      return;
    }

    setSaving(true);
    try {
      if (form.id) {
        const payload: Record<string, unknown> = {
          name,
          ...(slug ? { slug } : {}),
          sortOrder: sortOrderNumber,
          isActive: form.isActive,
          parentCategory: form.parentCategory || null,
          description: description || null,
          image: image || null,
        };
        await apiFetch(`/api/v1/admin/categories/${form.id}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
        success(`Category "${name}" updated.`);
      } else {
        const payload: Record<string, unknown> = {
          name,
          ...(slug ? { slug } : {}),
          ...(description ? { description } : {}),
          ...(image ? { image } : {}),
          ...(form.parentCategory ? { parentCategory: form.parentCategory } : {}),
          sortOrder: sortOrderNumber,
          isActive: form.isActive,
        };
        await apiFetch('/api/v1/admin/categories', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        success(`Category "${name}" created.`);
      }
      setForm(null);
      state.reload();
    } catch (err) {
      setFormError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleting) return;
    setDeleteBusy(true);
    try {
      await apiFetch(`/api/v1/admin/categories/${deleting.id}`, { method: 'DELETE' });
      success(`Category "${deleting.name}" deleted.`);
      setDeleting(null);
      state.reload();
    } catch (err) {
      toastError(errorMessage(err));
    } finally {
      setDeleteBusy(false);
    }
  };

  const parentName = (id: string | null | undefined) =>
    id ? categories.find((category) => category.id === id)?.name ?? 'Unknown category' : null;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-widest text-brand-600">Administration</p>
          <h1 className="mt-1 inline-flex items-center gap-2 text-2xl font-extrabold tracking-tight text-brand-950">
            <FolderTree className="size-6 text-brand-600" /> Categories
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Organise the marketplace taxonomy. Inactive categories stay hidden from sellers and buyers.
          </p>
        </div>
        <Button onClick={openCreate}>
          <Plus className="size-4" /> New category
        </Button>
      </div>

      {state.error ? (
        <ErrorState message={state.error} onRetry={state.reload} />
      ) : state.loading ? (
        <LoadingBlock label="Loading categories…" />
      ) : categories.length === 0 ? (
        <EmptyState
          icon={<FolderTree className="size-6" />}
          title="No categories yet"
          description="Create your first category so sellers can start listing items."
          action={
            <Button size="sm" onClick={openCreate}>
              <Plus className="size-4" /> New category
            </Button>
          }
        />
      ) : (
        <div className="space-y-3">
          {categories.map((category) => (
            <Card key={category.id} className="p-4">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
                <div className="flex size-14 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-brand-50 text-brand-600">
                  {category.image ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={category.image} alt="" className="size-full object-cover" />
                  ) : (
                    <FolderTree className="size-6" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-base font-bold text-brand-950">{category.name}</h2>
                    <Badge tone={category.isActive ? 'green' : 'slate'}>
                      {category.isActive ? 'Active' : 'Inactive'}
                    </Badge>
                    <span className="rounded-full bg-brand-50 px-2 py-0.5 text-[11px] font-semibold text-brand-700">
                      {category.listingCount} live listing{category.listingCount === 1 ? '' : 's'}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Slug: <span className="font-mono">{category.slug}</span> · Sort order {category.sortOrder}
                    {category.parentCategory
                      ? ` · Parent: ${parentName(category.parentCategory)}`
                      : ''}
                    {category.createdAt ? ` · Created ${formatDate(category.createdAt)}` : ''}
                  </p>
                  {category.description ? (
                    <p className="mt-1 line-clamp-2 text-sm text-slate-600">{category.description}</p>
                  ) : null}
                </div>
                <div className="flex shrink-0 flex-wrap gap-2">
                  <Button variant="outline" size="sm" onClick={() => openEdit(category)}>
                    <Pencil className="size-3.5" /> Edit
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="text-rose-600 hover:bg-rose-50"
                    onClick={() => setDeleting(category)}
                  >
                    <Trash2 className="size-3.5" /> Delete
                  </Button>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      <Modal
        open={Boolean(form)}
        onClose={() => {
          if (!saving) setForm(null);
        }}
        title={form?.id ? 'Edit category' : 'New category'}
        maxWidth="max-w-2xl"
        footer={
          <>
            <Button variant="ghost" onClick={() => setForm(null)} disabled={saving}>
              Cancel
            </Button>
            <Button type="submit" form="category-form" loading={saving}>
              {form?.id ? 'Save changes' : 'Create category'}
            </Button>
          </>
        }
      >
        {form ? (
          <form id="category-form" onSubmit={submitForm} className="space-y-4" noValidate>
            {formError ? <Alert tone="error">{formError}</Alert> : null}
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Name" htmlFor="category-name" required hint="2–100 characters">
                <Input
                  id="category-name"
                  value={form.name}
                  onChange={(event) => updateForm('name', event.target.value)}
                  placeholder="e.g. Electronics"
                  maxLength={100}
                  required
                />
              </Field>
              <Field
                label="Slug"
                htmlFor="category-slug"
                hint={form.id ? 'Lowercase letters, numbers and hyphens.' : 'Leave blank to generate from name.'}
              >
                <Input
                  id="category-slug"
                  value={form.slug}
                  onChange={(event) => updateForm('slug', event.target.value)}
                  placeholder="electronics"
                  maxLength={100}
                />
              </Field>
              <Field label="Parent category" htmlFor="category-parent">
                <Select
                  id="category-parent"
                  value={form.parentCategory}
                  onChange={(event) => updateForm('parentCategory', event.target.value)}
                >
                  <option value="">None (top-level category)</option>
                  {categories
                    .filter((category) => category.id !== form.id)
                    .map((category) => (
                      <option key={category.id} value={category.id}>
                        {category.name}
                      </option>
                    ))}
                </Select>
              </Field>
              <Field label="Sort order" htmlFor="category-sort" hint="Lower numbers appear first.">
                <Input
                  id="category-sort"
                  type="number"
                  min={0}
                  max={100000}
                  step={1}
                  value={form.sortOrder}
                  onChange={(event) => updateForm('sortOrder', event.target.value)}
                />
              </Field>
              <Field
                label="Image URL"
                htmlFor="category-image"
                className="sm:col-span-2"
                hint="Optional http(s) image shown on the categories page."
              >
                <Input
                  id="category-image"
                  value={form.image}
                  onChange={(event) => updateForm('image', event.target.value)}
                  placeholder="https://example.com/category.jpg"
                />
              </Field>
              <Field
                label="Description"
                htmlFor="category-description"
                className="sm:col-span-2"
                hint="Optional, up to 500 characters."
              >
                <Textarea
                  id="category-description"
                  value={form.description}
                  onChange={(event) => updateForm('description', event.target.value)}
                  placeholder="What belongs in this category?"
                  rows={3}
                  maxLength={500}
                />
              </Field>
            </div>
            <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-brand-100 bg-brand-50/60 px-3.5 py-3 text-sm font-medium text-brand-900">
              <input
                type="checkbox"
                checked={form.isActive}
                onChange={(event) => updateForm('isActive', event.target.checked)}
                className="size-4 accent-brand-600"
              />
              Active — visible to buyers and available for new listings
            </label>
          </form>
        ) : null}
      </Modal>

      <Modal
        open={Boolean(deleting)}
        onClose={() => {
          if (!deleteBusy) setDeleting(null);
        }}
        title="Delete this category?"
        footer={
          <>
            <Button variant="ghost" onClick={() => setDeleting(null)} disabled={deleteBusy}>
              Keep category
            </Button>
            <Button variant="danger" loading={deleteBusy} onClick={() => void confirmDelete()}>
              <Trash2 className="size-4" /> Delete category
            </Button>
          </>
        }
      >
        <p className="text-sm leading-6 text-slate-600">
          Deleting a category is permanent. Categories that still have listings or child categories cannot
          be deleted — archive or reassign those first.
        </p>
        {deleting ? (
          <p className="mt-2 text-sm font-semibold text-brand-950">{deleting.name}</p>
        ) : null}
      </Modal>
    </div>
  );
}
