import type { Request, Response } from 'express';

import { asyncHandler } from '../lib/async-handler.js';
import * as assistantService from '../services/assistant.service.js';
import { parseAssistantChat } from '../validation/assistant.schemas.js';

export const chat = asyncHandler(async (req: Request, res: Response) => {
  const input = parseAssistantChat(req.body);
  const result = await assistantService.chatWithAssistant(input);

  res.status(200).json({ success: true, data: result });
});
