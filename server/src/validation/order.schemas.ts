import { z } from 'zod';

import { ORDER_STATUSES, PAYMENT_STATUSES } from '../types/domain.js';
import { objectIdSchema, parseOrThrow } from './schemas.js';

const deliveryAddressSchema = z
  .object({
    recipient: z.string().trim().min(2).max(100),
    phone: z.string().trim().min(6).max(30),
    address: z.string().trim().min(5).max(300),
    division: z.string().trim().min(1).max(100).optional(),
    district: z.string().trim().min(1).max(100).optional(),
  })
  .strict();

const orderItemInputSchema = z
  .object({
    listingId: objectIdSchema,
    quantity: z.number().int().min(1).max(100).default(1),
  })
  .strict();

export const createOrderSchema = z
  .object({
    items: z.array(orderItemInputSchema).min(1).max(20),
    deliveryAddress: deliveryAddressSchema,
    buyerMessage: z.string().trim().max(500).optional(),
  })
  .strict();

export const orderQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).max(10000).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    status: z.enum(ORDER_STATUSES).optional(),
    paymentStatus: z.enum(PAYMENT_STATUSES).optional(),
  })
  .strict();

export const adminOrderQuerySchema = orderQuerySchema
  .extend({
    search: z.string().trim().min(1).max(100).optional(),
    from: z.string().datetime().optional(),
    to: z.string().datetime().optional(),
  })
  .strict();

export const orderNoteSchema = z
  .object({
    note: z.string().trim().max(500).optional(),
  })
  .strict();

export const updateOrderStatusSchema = z
  .object({
    status: z.enum(ORDER_STATUSES),
    note: z.string().trim().max(500).optional(),
  })
  .strict();

export const parseCreateOrder = (input: unknown) => parseOrThrow(createOrderSchema, input ?? {});
export const parseOrderQuery = (input: unknown) => parseOrThrow(orderQuerySchema, input ?? {});
export const parseAdminOrderQuery = (input: unknown) =>
  parseOrThrow(adminOrderQuerySchema, input ?? {});
export const parseOrderNote = (input: unknown) => parseOrThrow(orderNoteSchema, input ?? {});
export const parseUpdateOrderStatus = (input: unknown) =>
  parseOrThrow(updateOrderStatusSchema, input ?? {});
