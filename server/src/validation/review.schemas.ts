import { z } from 'zod';

import { REVIEW_STATUSES } from '../types/domain.js';
import { objectIdSchema, parseOrThrow } from './schemas.js';

export const createReviewSchema = z
  .object({
    orderId: objectIdSchema,
    listingId: objectIdSchema.optional(),
    rating: z.number().int().min(1).max(5),
    comment: z.string().trim().min(2).max(2000),
  })
  .strict();

export const updateReviewSchema = z
  .object({
    rating: z.number().int().min(1).max(5).optional(),
    comment: z.string().trim().min(2).max(2000).optional(),
  })
  .strict()
  .refine((data) => data.rating !== undefined || data.comment !== undefined, {
    message: 'At least one of rating or comment is required',
  });

export const reviewQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).max(10000).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
  })
  .strict();

export const adminReviewQuerySchema = reviewQuerySchema
  .extend({
    status: z.enum(REVIEW_STATUSES).optional(),
    rating: z.coerce.number().int().min(1).max(5).optional(),
    search: z.string().trim().min(1).max(100).optional(),
  })
  .strict();

export const updateReviewStatusSchema = z
  .object({
    status: z.enum(REVIEW_STATUSES),
    note: z.string().trim().max(500).optional(),
  })
  .strict();

export const parseCreateReview = (input: unknown) => parseOrThrow(createReviewSchema, input ?? {});
export const parseUpdateReview = (input: unknown) => parseOrThrow(updateReviewSchema, input ?? {});
export const parseReviewQuery = (input: unknown) => parseOrThrow(reviewQuerySchema, input ?? {});
export const parseAdminReviewQuery = (input: unknown) =>
  parseOrThrow(adminReviewQuerySchema, input ?? {});
export const parseUpdateReviewStatus = (input: unknown) =>
  parseOrThrow(updateReviewStatusSchema, input ?? {});
