import { Router } from 'express';

import { createProtectedAuthRouter } from './auth.routes.js';
import { createAdminRouter } from './admin.routes.js';
import { createAnalyticsRouter } from './analytics.routes.js';
import { createAssistantRouter } from './assistant.routes.js';
import { createCategoryRouter } from './category.routes.js';
import { createHealthRouter } from './health.routes.js';
import { createListingRouter } from './listing.routes.js';
import { createMeRouter } from './me.routes.js';
import { createNotificationRouter } from './notification.routes.js';
import { createOrderRouter } from './order.routes.js';
import { createPaymentRouter } from './payment.routes.js';
import { createReviewRouter } from './review.routes.js';
import { createSellerRouter } from './seller.routes.js';
import { createUploadRouter } from './upload.routes.js';
import { createWishlistRouter } from './wishlist.routes.js';

/** Single mount point for every route in the application. */
export const createApiRouter = (): Router => {
  const router = Router();

  router.use('/health', createHealthRouter());
  router.use('/api/v1/auth', createProtectedAuthRouter());
  router.use('/api/v1/me', createMeRouter());
  router.use('/api/v1/categories', createCategoryRouter());
  router.use('/api/v1/seller', createSellerRouter());
  router.use('/api/v1/listings', createListingRouter());
  router.use('/api/v1/wishlist', createWishlistRouter());
  router.use('/api/v1/orders', createOrderRouter());
  router.use('/api/v1/payments', createPaymentRouter());
  router.use('/api/v1/reviews', createReviewRouter());
  router.use('/api/v1/analytics', createAnalyticsRouter());
  router.use('/api/v1/assistant', createAssistantRouter());
  router.use('/api/v1/notifications', createNotificationRouter());
  router.use('/api/v1/uploads', createUploadRouter());
  router.use('/api/v1/admin', createAdminRouter());

  return router;
};
