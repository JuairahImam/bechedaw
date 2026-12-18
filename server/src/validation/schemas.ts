import { z } from 'zod';

import { badRequest } from '../lib/http-error.js';

export const objectIdSchema = z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid ObjectId');

/** Better Auth user ids are 24-character hex strings stored as ObjectIds. */
export const userIdSchema = z
  .string()
  .regex(/^[0-9a-fA-F]{24}$/, 'Invalid user id');

export const sellerApplySchema = z
  .object({ statement: z.string().trim().max(1000).optional() })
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
