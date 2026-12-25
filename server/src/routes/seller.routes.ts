import { Router } from 'express';

import {
  applyForSeller,
  getMyApplication,
  updateMyApplication,
  getSellerStatus,
} from '../controllers/seller.controller.js';
import {
  authenticateJWT,
  rejectBannedUser,
  requireApprovedSeller,
} from '../middlewares/authorize.js';

export const createSellerRouter = (): Router => {
  const router = Router();

  router.use(authenticateJWT, rejectBannedUser);

  router.post('/apply', applyForSeller);
  router.get('/application/me', getMyApplication);
  router.patch('/application/me', updateMyApplication);

  // A small seller-only endpoint used to exercise the approval gate. It is not
  // a listing/order feature and exposes only the caller's authorization state.
  router.get('/status', requireApprovedSeller, getSellerStatus);

  return router;
};
