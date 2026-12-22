import { z } from 'zod';

import { objectIdSchema, parseOrThrow } from './schemas.js';

const categoryName = z.string().trim().min(2).max(100);
const categorySlug = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Invalid slug');
const categoryDescription = z.string().trim().max(500);
const categoryImage = z
  .string()
  .trim()
  .max(2048)
  .refine((value) => /^https?:\/\/\S+$/i.test(value), {
    message: 'image must be an http(s) URL',
  });
const parentCategory = objectIdSchema.nullable();
const sortOrder = z.number().int().min(0).max(100000);

export const slugParamSchema = categorySlug;

export const createCategorySchema = z
  .object({
    name: categoryName,
    slug: categorySlug.optional(),
    description: categoryDescription.optional(),
    image: categoryImage.optional(),
    parentCategory: parentCategory.optional(),
    isActive: z.boolean().optional(),
    sortOrder: sortOrder.optional(),
  })
  .strict();

export const updateCategorySchema = z
  .object({
    name: categoryName.optional(),
    slug: categorySlug.optional(),
    description: categoryDescription.nullable().optional(),
    image: categoryImage.nullable().optional(),
    parentCategory: parentCategory.optional(),
    isActive: z.boolean().optional(),
    sortOrder: sortOrder.optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, {
    message: 'At least one category field is required',
  });

export type CreateCategoryInput = z.infer<typeof createCategorySchema>;
export type UpdateCategoryInput = z.infer<typeof updateCategorySchema>;

export const parseCreateCategory = (input: unknown): CreateCategoryInput =>
  parseOrThrow(createCategorySchema, input ?? {});

export const parseUpdateCategory = (input: unknown): UpdateCategoryInput =>
  parseOrThrow(updateCategorySchema, input ?? {});

/** Derives a URL-safe slug from a category name when one is not supplied. */
export const slugify = (name: string): string =>
  name
    .normalize('NFKD')
    .replace(/[^\w\s-]/g, '')
    .toLowerCase()
    .trim()
    .replace(/[\s_]+/g, '-')
    .replace(/-+/g, '-')
    .slice(0, 100);
