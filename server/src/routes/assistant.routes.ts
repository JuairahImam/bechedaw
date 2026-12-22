import { Router } from 'express';

import * as assistantController from '../controllers/assistant.controller.js';
import { createRateLimiter } from '../middlewares/rate-limit.js';

export const createAssistantRouter = (): Router => {
  const router = Router();
  const limiter = createRateLimiter({ windowMs: 60_000, max: 20 });

  router.post('/chat', limiter, assistantController.chat);

  return router;
};
