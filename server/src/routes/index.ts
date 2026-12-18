import { Router } from 'express';

import { createProtectedAuthRouter } from './auth.routes.js';
import { createAdminRouter } from './admin.routes.js';
import { createHealthRouter } from './health.routes.js';
import { createSellerRouter } from './seller.routes.js';

/** Single mount point for every route in the application. */
export const createApiRouter = (): Router => {
  const router = Router();

  router.use('/health', createHealthRouter());
  router.use('/api/v1/auth', createProtectedAuthRouter());
  router.use('/api/v1/seller', createSellerRouter());
  router.use('/api/v1/admin', createAdminRouter());

  return router;
};
