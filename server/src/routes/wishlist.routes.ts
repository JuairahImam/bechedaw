import { Router } from 'express';

import * as wishlistController from '../controllers/wishlist.controller.js';
import { authenticateJWT, rejectBannedUser } from '../middlewares/authorize.js';

/** Every wishlist route derives ownership from the authenticated JWT identity. */
export const createWishlistRouter = (): Router => {
  const router = Router();

  router.use(authenticateJWT, rejectBannedUser);

  router.get('/', wishlistController.getWishlist);
  router.delete('/', wishlistController.clearWishlist);
  router.post('/:listingId', wishlistController.addToWishlist);
  router.delete('/:listingId', wishlistController.removeFromWishlist);

  return router;
};
