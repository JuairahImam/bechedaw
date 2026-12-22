import { Router } from 'express';

import * as analyticsController from '../controllers/analytics.controller.js';
import {
  authenticateJWT,
  authorize,
  rejectBannedUser,
  requireApprovedSeller,
} from '../middlewares/authorize.js';

export const createAnalyticsRouter = (): Router => {
  const router = Router();

  router.use(authenticateJWT, rejectBannedUser);

  router.get('/user', analyticsController.getUserAnalytics);
  router.get('/seller', requireApprovedSeller, analyticsController.getSellerAnalytics);
  router.get('/admin', authorize('ADMIN'), analyticsController.getAdminAnalytics);

  return router;
};
