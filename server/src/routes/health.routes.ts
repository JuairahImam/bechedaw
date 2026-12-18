import { Router } from 'express';

import { healthController } from '../controllers/health.controller.js';
import { readinessController } from '../controllers/readiness.controller.js';

export const createHealthRouter = (): Router => {
  const router = Router();
  router.get('/', healthController.getHealth);
  router.get('/ready', readinessController.getReadiness);

  return router;
};
