import { z } from 'zod';

import { parseOrThrow } from './schemas.js';

export const notificationQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).max(10000).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    unreadOnly: z
      .enum(['true', 'false'])
      .transform((value) => value === 'true')
      .optional(),
  })
  .strict();

export const parseNotificationQuery = (input: unknown) =>
  parseOrThrow(notificationQuerySchema, input ?? {});
