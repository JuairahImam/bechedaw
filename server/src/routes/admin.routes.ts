import { readApplicationDocument } from '../services/private-document.service.js';
import { asyncHandler } from '../lib/async-handler.js';
import { parseObjectId } from '../validation/schemas.js';
import { Router } from 'express';

import * as adminController from '../controllers/admin.controller.js';
import * as analyticsController from '../controllers/analytics.controller.js';
import { authenticateJWT, authorize, rejectBannedUser } from '../middlewares/authorize.js';
import { createAdminCategoryRouter } from './admin-category.routes.js';
import { createAdminListingRouter } from './admin-listing.routes.js';
import { createAdminOrderRouter } from './admin-order.routes.js';
import { createAdminTransactionRouter } from './admin-payment.routes.js';
import { createAdminReviewRouter } from './admin-review.routes.js';

export const createAdminRouter = (): Router => {
  const router = Router();

  router.use(authenticateJWT, rejectBannedUser, authorize('ADMIN'));

  router.use('/categories', createAdminCategoryRouter());
  router.use('/listings', createAdminListingRouter());
  router.use('/orders', createAdminOrderRouter());
  router.use('/transactions', createAdminTransactionRouter());
  router.use('/reviews', createAdminReviewRouter());
  router.get('/analytics', analyticsController.getAdminAnalytics);

  router.get('/sellers', adminController.listSellers);
  router.get('/sellers/applications', adminController.listApplications);
  router.get('/sellers/applications/:id/document', asyncHandler(async (req, res) => {
    const doc = await readApplicationDocument(parseObjectId(req.params.id));
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Type', doc.mimeType);
    res.setHeader('Content-Disposition', 'attachment; filename="seller-document"');
    res.send(doc.bytes);
  }));
  router.get('/sellers/applications/:id', adminController.getApplication);
  router.patch('/sellers/applications/:id/approve', adminController.approveApplication);
  router.patch('/sellers/applications/:id/reject', adminController.rejectApplication);
  // :id is the seller's userId (historical application ids are still resolved).
  router.patch('/sellers/:id/suspend', adminController.suspendSeller);
  router.patch('/sellers/:id/restore', adminController.restoreSeller);
  router.get('/sellers/:id/overview', adminController.getSellerOverview);

  router.get('/users', adminController.listUsers);
  router.get('/users/:id', adminController.getUser);
  router.patch('/users/:id/verify', adminController.verifyUser);
  router.patch('/users/:id/revoke-verification', adminController.revokeUserVerification);
  router.patch('/users/:id/ban', adminController.banUser);
  router.patch('/users/:id/unban', adminController.unbanUser);
  router.patch('/users/:id/promote-to-seller', adminController.promoteToSeller);

  return router;
};
