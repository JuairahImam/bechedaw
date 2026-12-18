import { Router } from 'express';

import { createProtectedAuthRouter } from './auth.routes.js';
import { createHealthRouter } from './health.routes.js';

/** Single mount point for every route in the application. */
export const createApiRouter = (): Router => {
  const router = Router();

  router.use('/health', createHealthRouter());
  router.use('/api/v1/auth', createProtectedAuthRouter());

  return router;
};
