import { Router } from 'express';

import * as adminListingController from '../controllers/admin-listing.controller.js';

/** Mounted inside the admin router, which already enforces ADMIN access. */
export const createAdminListingRouter = (): Router => {
  const router = Router();

  router.get('/', adminListingController.listListings);
  router.get('/:id', adminListingController.getListing);
  router.patch('/:id/approve', adminListingController.approveListing);
  router.patch('/:id/reject', adminListingController.rejectListing);
  router.patch('/:id/feature', adminListingController.featureListing);
  router.delete('/:id', adminListingController.removeListing);

  return router;
};
