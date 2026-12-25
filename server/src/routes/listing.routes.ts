import { Router } from 'express';

import * as listingController from '../controllers/listing.controller.js';
import {
  authenticateJWT,
  rejectBannedUser,
  requireApprovedSeller,
} from '../middlewares/authorize.js';

const sellerGuard = [authenticateJWT, rejectBannedUser, requireApprovedSeller] as const;

export const createListingRouter = (): Router => {
  const router = Router();

  // Public routes first. `/my` must precede `/:id` so it is never treated as an id.
  router.get('/', listingController.listPublicListings);
  router.get('/stats', listingController.getListingStats);

  router.get('/my', ...sellerGuard, listingController.listMyListings);
  router.get('/my/:id', ...sellerGuard, listingController.getMyListing);

  router.post('/', ...sellerGuard, listingController.createListing);
  router.post('/:id/feature-request', ...sellerGuard, listingController.requestListingFeature);
  router.patch('/:id', ...sellerGuard, listingController.updateMyListing);
  router.delete('/:id', ...sellerGuard, listingController.archiveMyListing);

  router.get('/:id', listingController.getPublicListing);

  return router;
};
