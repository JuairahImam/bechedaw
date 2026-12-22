import { z } from 'zod';

import { parseOrThrow } from './schemas.js';

const nullable = <T extends z.ZodTypeAny>(schema: T) => z.union([schema, z.null()]);

export const profileImageSchema = z
  .url()
  .max(2048)
  .refine((value) => /^https?:\/\//i.test(value), {
    message: 'profileImage must be an http(s) URL',
  });

export const phoneSchema = z
  .string()
  .trim()
  .regex(/^\+?[0-9][0-9\s-]{5,19}$/, 'Invalid phone number');

/** Strict whitelist: role, sellerStatus, isBanned, isVerified and email are never accepted. */
export const profileUpdateSchema = z
  .object({
    name: z.string().trim().min(2).max(100).optional(),
    profileImage: nullable(profileImageSchema).optional(),
    phone: nullable(phoneSchema).optional(),
    address: nullable(z.string().trim().min(1).max(300)).optional(),
    businessName: nullable(z.string().trim().min(2).max(100)).optional(),
    businessDescription: nullable(z.string().trim().min(2).max(1000)).optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, {
    message: 'At least one profile field is required',
    path: [],
  });

export type ProfileUpdateInput = z.infer<typeof profileUpdateSchema>;

export const parseProfileUpdate = (input: unknown): ProfileUpdateInput =>
  parseOrThrow(profileUpdateSchema, input ?? {});
