import { z } from 'zod';

import { LISTING_CONDITIONS, LISTING_STATUSES } from '../types/domain.js';
import { objectIdSchema, parseOrThrow } from './schemas.js';

const imageSchema = z
  .object({
    url: z.string().trim().min(1).max(2048),
    publicId: z.string().trim().max(255).optional(),
    alt: z.string().trim().max(200).optional(),
    sortOrder: z.number().int().min(0).default(0),
  })
  .strict();

const locationSchema = z
  .object({
    division: z.string().trim().min(1).max(100),
    district: z.string().trim().min(1).max(100),
    area: z.string().trim().min(1).max(150),
    address: z.string().trim().max(300).optional(),
  })
  .strict();

const positiveMoney = z.number().int().min(1);

export const createListingSchema = z
  .object({
    title: z.string().trim().min(5).max(150),
    description: z.string().trim().min(10).max(5000),
    category: objectIdSchema,
    price: positiveMoney,
    originalPrice: positiveMoney.optional(),
    condition: z.enum(LISTING_CONDITIONS),
    images: z.array(imageSchema).max(20).default([]),
    location: locationSchema,
    isAvailable: z.boolean().default(true),
    stockQuantity: z.number().int().min(1).max(100000).default(1),
  })
  .strict()
  .refine((value) => value.originalPrice === undefined || value.originalPrice >= value.price, {
    message: 'originalPrice must be greater than or equal to price',
    path: ['originalPrice'],
  });

export const updateListingSchema = z
  .object({
    title: z.string().trim().min(5).max(150).optional(),
    description: z.string().trim().min(10).max(5000).optional(),
    category: objectIdSchema.optional(),
    price: positiveMoney.optional(),
    originalPrice: positiveMoney.optional().nullable(),
    condition: z.enum(LISTING_CONDITIONS).optional(),
    images: z.array(imageSchema).max(20).optional(),
    location: locationSchema.optional(),
    isAvailable: z.boolean().optional(),
    stockQuantity: z.number().int().min(0).max(100000).optional(),
  })
  .strict()
  .refine(
    (value) =>
      value.price === undefined ||
      value.originalPrice === undefined ||
      value.originalPrice === null ||
      value.originalPrice >= value.price,
    { message: 'originalPrice must be greater than or equal to price', path: ['originalPrice'] },
  );

export const paginationSchema = z
  .object({
    page: z.coerce.number().int().min(1).max(10000).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
  })
  .strict();

export const searchQuerySchema = z
  .object({
    search: z.string().trim().min(1).max(100).optional(),
    category: z
      .string()
      .trim()
      .refine((value) => objectIdSchema.safeParse(value).success || /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value), {
        message: 'Invalid category id or slug',
      })
      .optional(),
    condition: z.enum(LISTING_CONDITIONS).optional(),
    minPrice: z.coerce.number().int().min(0).optional(),
    maxPrice: z.coerce.number().int().min(0).optional(),
    division: z.string().trim().min(1).max(100).optional(),
    district: z.string().trim().min(1).max(100).optional(),
    area: z.string().trim().min(1).max(150).optional(),
    featured: z
      .enum(['true', 'false'])
      .transform((value) => value === 'true')
      .optional(),
    page: z.coerce.number().int().min(1).max(10000).default(1),
    limit: z.coerce.number().int().min(1).max(50).default(20),
    sort: z.enum(['newest', 'oldest', 'price_asc', 'price_desc', 'popular']).default('newest'),
  })
  .strict()
  .refine(
    (value) =>
      value.minPrice === undefined || value.maxPrice === undefined || value.minPrice <= value.maxPrice,
    { message: 'minPrice must be less than or equal to maxPrice', path: ['minPrice'] },
  );

export type SearchQuery = z.infer<typeof searchQuerySchema>;

export const parseSearchQuery = (input: unknown) => parseOrThrow(searchQuerySchema, input ?? {});

export const moderationQuerySchema = paginationSchema
  .extend({
    status: z.enum(LISTING_STATUSES).optional(),
    search: z.string().trim().min(1).max(100).optional(),
    category: z
      .string()
      .trim()
      .refine(
        (value) =>
          objectIdSchema.safeParse(value).success || /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value),
        { message: 'Invalid category id or slug' },
      )
      .optional(),
    condition: z.enum(LISTING_CONDITIONS).optional(),
    seller: objectIdSchema.optional(),
    sort: z
      .enum(['newest', 'oldest', 'price_asc', 'price_desc', 'popular'])
      .default('newest'),
  })
  .strict();

export type ModerationQuery = z.infer<typeof moderationQuerySchema>;

export const rejectListingSchema = z
  .object({ reason: z.string().trim().min(5).max(500) })
  .strict();

export const moderationNoteSchema = z
  .object({ note: z.string().trim().max(500).optional() })
  .strict();

export const featureListingSchema = z
  .object({ isFeatured: z.boolean() })
  .strict();

export const parseCreateListing = (input: unknown) => parseOrThrow(createListingSchema, input ?? {});
export const parseUpdateListing = (input: unknown) => parseOrThrow(updateListingSchema, input ?? {});
export const parsePagination = (input: unknown) => parseOrThrow(paginationSchema, input ?? {});
export const parseModerationQuery = (input: unknown) => parseOrThrow(moderationQuerySchema, input ?? {});
export const parseRejection = (input: unknown) => parseOrThrow(rejectListingSchema, input ?? {});
export const parseModerationNote = (input: unknown) => parseOrThrow(moderationNoteSchema, input ?? {});
export const parseFeatureListing = (input: unknown) => parseOrThrow(featureListingSchema, input ?? {});
