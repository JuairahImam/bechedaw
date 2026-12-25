import { z } from 'zod';

import { badRequest } from '../lib/http-error.js';
import { ROLES, SELLER_STATUSES } from '../types/domain.js';

export const objectIdSchema = z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid ObjectId');

/** Better Auth user ids are 24-character hex strings stored as ObjectIds. */
export const userIdSchema = z
  .string()
  .regex(/^[0-9a-fA-F]{24}$/, 'Invalid user id');

const documentReferenceSchema = z
  .string()
  .trim()
  .refine(
    (value) =>
      (/^https?:\/\/\S+$/i.test(value) && value.length <= 2048) ||
      (/^[A-Za-z0-9._:/-]{3,128}$/.test(value)),
    { message: 'nidOrDocument must be an http(s) URL or a 3-128 character document reference' },
  );

/**
 * Business fields are optional for backwards compatibility with the existing
 * seller approval workflow, but strictly validated whenever supplied.
 */
export const sellerApplySchema = z
  .object({
    statement: z.string().trim().max(1000).optional(),
    businessName: z.string().trim().min(2).max(100).optional(),
    businessDescription: z.string().trim().min(2).max(1000).optional(),
    nidOrDocument: documentReferenceSchema.optional(),
  })
  .strict();

export const decisionSchema = z
  .object({ note: z.string().trim().max(500).optional() })
  .strict();

export const banSchema = z
  .object({ reason: z.string().trim().max(500).optional() })
  .strict();

/** Strict parsing prevents mass assignment of server-owned fields. */
export const parseOrThrow = <T extends z.ZodTypeAny>(schema: T, input: unknown): z.infer<T> => {
  const result = schema.safeParse(input);
  if (!result.success) {
    throw badRequest('Invalid request payload', 'VALIDATION_ERROR');
  }
  return result.data;
};

export const parseObjectId = (value: string): string => parseOrThrow(objectIdSchema, value);

export const parseUserId = (value: string): string => parseOrThrow(userIdSchema, value);

const adminPaginationFields = {
  page: z.coerce.number().int().min(1).max(10000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
};

const sellerStatusQuery = z
  .string()
  .trim()
  .transform((value) => value.toUpperCase())
  .pipe(z.enum(SELLER_STATUSES));

const roleQuery = z
  .string()
  .trim()
  .transform((value) => value.toUpperCase())
  .pipe(z.enum(ROLES));

const searchQuery = z.string().trim().min(1).max(100).optional();

export const adminApplicationsQuerySchema = z
  .object({
    ...adminPaginationFields,
    status: sellerStatusQuery.optional(),
    search: searchQuery,
  })
  .strict();

export const adminSellerQuerySchema = z
  .object({
    ...adminPaginationFields,
    status: sellerStatusQuery.optional(),
    search: searchQuery,
  })
  .strict();

export const adminUsersQuerySchema = z
  .object({
    ...adminPaginationFields,
    role: roleQuery.optional(),
    sellerStatus: sellerStatusQuery.optional(),
    search: searchQuery,
  })
  .strict();

export const parseAdminApplicationsQuery = (input: unknown) =>
  parseOrThrow(adminApplicationsQuerySchema, input ?? {});
export const parseAdminSellerQuery = (input: unknown) =>
  parseOrThrow(adminSellerQuerySchema, input ?? {});
export const parseAdminUsersQuery = (input: unknown) =>
  parseOrThrow(adminUsersQuerySchema, input ?? {});
