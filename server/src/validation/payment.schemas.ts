import { z } from 'zod';

import { PAYMENT_PROVIDERS, PAYMENT_STATUSES } from '../types/domain.js';
import { objectIdSchema, parseOrThrow } from './schemas.js';

export const initiatePaymentSchema = z
  .object({
    orderId: objectIdSchema,
    provider: z.enum(PAYMENT_PROVIDERS).default('STRIPE'),
  })
  .strict();

export const verifyStripeSessionSchema = z
  .object({
    sessionId: z.string().trim().min(5).max(255),
  })
  .strict();

export const paymentQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).max(10000).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    status: z.enum(PAYMENT_STATUSES).optional(),
    provider: z.enum(PAYMENT_PROVIDERS).optional(),
  })
  .strict();

export const adminPaymentQuerySchema = paymentQuerySchema
  .extend({
    search: z.string().trim().min(1).max(128).optional(),
    from: z.string().datetime().optional(),
    to: z.string().datetime().optional(),
  })
  .strict()
  .refine(
    (value) => !value.from || !value.to || new Date(value.from) <= new Date(value.to),
    { message: 'from must be before or equal to to', path: ['from'] },
  );

export const refundPaymentSchema = z
  .object({
    note: z.string().trim().max(500).optional(),
  })
  .strict();

export const parseInitiatePayment = (input: unknown) =>
  parseOrThrow(initiatePaymentSchema, input ?? {});
export const parseVerifyStripeSession = (input: unknown) =>
  parseOrThrow(verifyStripeSessionSchema, input ?? {});
export const parsePaymentQuery = (input: unknown) =>
  parseOrThrow(paymentQuerySchema, input ?? {});
export const parseAdminPaymentQuery = (input: unknown) =>
  parseOrThrow(adminPaymentQuerySchema, input ?? {});
export const parseRefundPayment = (input: unknown) =>
  parseOrThrow(refundPaymentSchema, input ?? {});
