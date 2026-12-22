import { z } from 'zod';

import { parseOrThrow } from './schemas.js';

const historyTurnSchema = z
  .object({
    role: z.enum(['user', 'assistant']),
    content: z.string().trim().min(1).max(1000),
  })
  .strict();

export const assistantChatSchema = z
  .object({
    message: z.string().trim().min(1).max(1000),
    history: z.array(historyTurnSchema).max(10).default([]),
  })
  .strict();

export const parseAssistantChat = (input: unknown) =>
  parseOrThrow(assistantChatSchema, input ?? {});
