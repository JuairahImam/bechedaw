import { Types } from 'mongoose';

import { badRequest, conflict, notFound } from '../lib/http-error.js';
import { CategoryModel, type CategoryDocument } from '../models/category.model.js';
import { ListingModel } from '../models/listing.model.js';
import type { CreateCategoryInput, UpdateCategoryInput } from '../validation/category.schemas.js';
import { slugify } from '../validation/category.schemas.js';

export interface CategoryView {
  id: string;
  name: string;
  slug: string;
  description?: string;
  image?: string;
  parentCategory: string | null;
  isActive: boolean;
  sortOrder: number;
  listingCount: number;
}

export interface AdminCategoryView extends CategoryView {
  createdAt: Date;
  updatedAt: Date;
}

type AggregatedCategory = Omit<CategoryDocument, '_id' | 'parentCategory'> & {
  _id: Types.ObjectId;
  parentCategory?: Types.ObjectId | null;
  listingCount: number;
};

const toView = (doc: AggregatedCategory | (Partial<CategoryDocument> & { _id: unknown })): CategoryView => {
  const count = 'listingCount' in doc && typeof doc.listingCount === 'number' ? doc.listingCount : 0;
  const parent = 'parentCategory' in doc ? doc.parentCategory : null;

  return {
    id: String(doc._id),
    name: doc.name ?? '',
    slug: doc.slug ?? '',
    ...(doc.description ? { description: doc.description } : {}),
    ...(doc.image ? { image: doc.image } : {}),
    parentCategory: parent ? String(parent) : null,
    isActive: doc.isActive ?? true,
    sortOrder: doc.sortOrder ?? 0,
    listingCount: count,
  };
};

const toAdminView = (
  doc: AggregatedCategory | (Partial<CategoryDocument> & { _id: unknown }),
): AdminCategoryView => ({
  ...toView(doc),
  createdAt: doc.createdAt ?? new Date(0),
  updatedAt: doc.updatedAt ?? new Date(0),
});

/** Single aggregation adds approved/available listing counts without N+1 queries. */
const aggregateCategories = async (
  match: Record<string, unknown>,
): Promise<CategoryView[]> => {
  const docs = await CategoryModel.aggregate<AggregatedCategory>([
    { $match: match },
    { $sort: { sortOrder: 1, name: 1 } },
    {
      $lookup: {
        from: 'listings',
        let: { categoryId: '$_id' },
        pipeline: [
          {
            $match: {
              $expr: {
                $and: [
                  { $eq: ['$category', '$$categoryId'] },
                  { $eq: ['$status', 'APPROVED'] },
                  { $eq: ['$isAvailable', true] },
                ],
              },
            },
          },
          { $count: 'count' },
        ],
        as: 'listingCounts',
      },
    },
    {
      $addFields: {
        listingCount: { $ifNull: [{ $first: '$listingCounts.count' }, 0] },
      },
    },
    {
      $project: {
        listingCounts: 0,
      },
    },
  ]);

  return docs.map(toView);
};

/** Builds an active-only tree; active children of inactive parents become roots. */
const buildTree = (categories: CategoryView[]): (CategoryView & { children: CategoryView[] })[] => {
  const activeIds = new Set(categories.map((category) => category.id));
  const nodes = new Map<string, CategoryView & { children: CategoryView[] }>();
  for (const category of categories) nodes.set(category.id, { ...category, children: [] });

  const roots: (CategoryView & { children: CategoryView[] })[] = [];
  for (const category of categories) {
    const node = nodes.get(category.id);
    if (!node) continue;
    const parent =
      category.parentCategory && activeIds.has(category.parentCategory)
        ? nodes.get(category.parentCategory)
        : undefined;

    if (parent && parent.id !== node.id) parent.children.push(node);
    else roots.push(node);
  }

  return roots;
};

export const listActiveCategories = async (): Promise<{
  categories: CategoryView[];
  tree: (CategoryView & { children: CategoryView[] })[];
  total: number;
}> => {
  const categories = await aggregateCategories({ isActive: true });
  return { categories, tree: buildTree(categories), total: categories.length };
};

export const getActiveCategoryById = async (
  id: string,
): Promise<CategoryView & { children: CategoryView[] }> => {
  if (!Types.ObjectId.isValid(id)) throw notFound('Category not found');

  const [category] = await aggregateCategories({ _id: new Types.ObjectId(id), isActive: true });
  if (!category) throw notFound('Category not found');

  const children = await aggregateCategories({ parentCategory: new Types.ObjectId(id), isActive: true });
  return { ...category, children };
};

export const getActiveCategoryBySlug = async (
  slug: string,
): Promise<CategoryView & { children: CategoryView[] }> => {
  const [category] = await aggregateCategories({ slug, isActive: true });
  if (!category) throw notFound('Category not found');

  const children = await aggregateCategories({ parentCategory: new Types.ObjectId(category.id), isActive: true });
  return { ...category, children };
};

const mapDuplicateKeyError = (error: unknown): never => {
  const keyPattern =
    typeof error === 'object' && error !== null && 'keyPattern' in error
      ? (error as { keyPattern?: Record<string, unknown> }).keyPattern
      : undefined;

  if (keyPattern && 'slug' in keyPattern) {
    throw conflict('A category with this slug already exists', 'DUPLICATE_SLUG');
  }
  if (keyPattern && 'name' in keyPattern) {
    throw conflict('A category with this name already exists', 'DUPLICATE_NAME');
  }
  throw conflict('A category with these details already exists', 'DUPLICATE_CATEGORY');
};

const assertUniqueFields = async (name?: string, slug?: string, excludeId?: string): Promise<void> => {
  const exclude = excludeId && Types.ObjectId.isValid(excludeId) ? { _id: { $ne: new Types.ObjectId(excludeId) } } : {};

  if (name && (await CategoryModel.exists({ name, ...exclude }))) {
    throw conflict('A category with this name already exists', 'DUPLICATE_NAME');
  }
  if (slug && (await CategoryModel.exists({ slug, ...exclude }))) {
    throw conflict('A category with this slug already exists', 'DUPLICATE_SLUG');
  }
};

const assertParentExists = async (parentId: string): Promise<Types.ObjectId> => {
  if (!Types.ObjectId.isValid(parentId)) {
    throw badRequest('Parent category does not exist', 'INVALID_PARENT_CATEGORY');
  }
  const exists = await CategoryModel.exists({ _id: new Types.ObjectId(parentId) });
  if (!exists) throw badRequest('Parent category does not exist', 'INVALID_PARENT_CATEGORY');
  return new Types.ObjectId(parentId);
};

/** Walks upward from the proposed parent to reject any cycle before saving. */
const assertNoCircularHierarchy = async (categoryId: string, parentId: string): Promise<void> => {
  const visited = new Set<string>([categoryId]);
  let current: string | null = parentId;

  while (current) {
    if (visited.has(current)) {
      throw badRequest('Category hierarchy cannot contain a cycle', 'CIRCULAR_CATEGORY_HIERARCHY');
    }
    visited.add(current);
    if (!Types.ObjectId.isValid(current)) break;
    const doc = await CategoryModel.findById(current).select('parentCategory').lean().exec();
    current = doc?.parentCategory ? String(doc.parentCategory) : null;
  }
};

export const listAllCategoriesForAdmin = async (): Promise<AdminCategoryView[]> => {
  const docs = await aggregateCategories({});
  const meta = await CategoryModel.find().select('createdAt updatedAt').lean().exec();
  const byId = new Map(meta.map((doc) => [String(doc._id), doc]));

  return docs.map((category) =>
    toAdminView({ ...category, ...(byId.get(category.id) ?? {}) } as AggregatedCategory),
  );
};

export const createCategory = async (input: CreateCategoryInput): Promise<AdminCategoryView> => {
  const slug = input.slug ?? slugify(input.name);
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
    throw badRequest('Invalid slug', 'VALIDATION_ERROR');
  }

  await assertUniqueFields(input.name, slug);
  const parent = input.parentCategory ? await assertParentExists(input.parentCategory) : null;

  try {
    const [created] = await CategoryModel.create([
      {
        name: input.name,
        slug,
        description: input.description,
        image: input.image,
        parentCategory: parent,
        isActive: input.isActive ?? true,
        sortOrder: input.sortOrder ?? 0,
      },
    ]);
    return toAdminView(created.toObject() as Partial<CategoryDocument> & { _id: unknown });
  } catch (error) {
    if (typeof error === 'object' && error !== null && 'code' in error && error.code === 11000) {
      mapDuplicateKeyError(error);
    }
    throw error;
  }
};

export const updateCategory = async (
  id: string,
  input: UpdateCategoryInput,
): Promise<AdminCategoryView> => {
  if (!Types.ObjectId.isValid(id)) throw notFound('Category not found');

  const existing = await CategoryModel.findById(id).lean().exec();
  if (!existing) throw notFound('Category not found');

  await assertUniqueFields(
    input.name && input.name !== existing.name ? input.name : undefined,
    input.slug && input.slug !== existing.slug ? input.slug : undefined,
    id,
  );

  if (input.parentCategory !== undefined && input.parentCategory !== null) {
    await assertParentExists(input.parentCategory);
    await assertNoCircularHierarchy(id, input.parentCategory);
  }

  const set: Record<string, unknown> = {};
  const unset: Record<string, 1> = {};

  for (const [key, value] of Object.entries(input)) {
    if (value === undefined) continue;
    if (value === null) {
      if (key === 'description' || key === 'image' || key === 'parentCategory') unset[key] = 1;
      continue;
    }
    if (key === 'parentCategory') set[key] = new Types.ObjectId(value as string);
    else set[key] = value;
  }

  const update: Record<string, unknown> = {};
  if (Object.keys(set).length > 0) update.$set = set;
  if (Object.keys(unset).length > 0) update.$unset = unset;

  try {
    if (Object.keys(update).length > 0) {
      await CategoryModel.updateOne({ _id: id }, update);
    }
    const updated = await CategoryModel.findById(id).lean().exec();
    if (!updated) throw notFound('Category not found');
    return toAdminView(updated as Partial<CategoryDocument> & { _id: unknown });
  } catch (error) {
    if (typeof error === 'object' && error !== null && 'code' in error && error.code === 11000) {
      mapDuplicateKeyError(error);
    }
    throw error;
  }
};

export const deleteCategory = async (id: string): Promise<{ id: string; deleted: true }> => {
  if (!Types.ObjectId.isValid(id)) throw notFound('Category not found');

  const existing = await CategoryModel.findById(id).select('_id').lean().exec();
  if (!existing) throw notFound('Category not found');

  if (await ListingModel.exists({ category: new Types.ObjectId(id) })) {
    throw conflict('Cannot delete a category referenced by listings', 'CATEGORY_HAS_LISTINGS');
  }

  if (await CategoryModel.exists({ parentCategory: new Types.ObjectId(id) })) {
    throw conflict('Cannot delete a category with child categories', 'CATEGORY_HAS_CHILDREN');
  }

  await CategoryModel.deleteOne({ _id: id });
  return { id, deleted: true };
};
