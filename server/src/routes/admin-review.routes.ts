import { Router } from 'express';

import * as adminReviewController from '../controllers/admin-review.controller.js';

/** Mounted behind authenticateJWT + rejectBannedUser + authorize('ADMIN'). */
export const createAdminReviewRouter = (): Router => {
  const router = Router();

  router.get('/', adminReviewController.listReviews);
  router.patch('/:id/status', adminReviewController.updateStatus);
  router.delete('/:id', adminReviewController.deleteReview);

  return router;
};
