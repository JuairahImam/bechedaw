import { Router } from 'express';

import * as reviewController from '../controllers/review.controller.js';
import { authenticateJWT, rejectBannedUser } from '../middlewares/authorize.js';

export const createReviewRouter = (): Router => {
  const router = Router();

  // Public discovery routes
  router.get('/testimonials', reviewController.listTestimonials);
  router.get('/listing/:listingId', reviewController.listListingReviews);
  router.get('/seller/:sellerId', reviewController.listSellerReviews);

  // Authenticated buyer review routes
  router.use(authenticateJWT, rejectBannedUser);

  router.get('/my', reviewController.listMyReviews);
  router.post('/', reviewController.createReview);
  router.patch('/:id', reviewController.updateMyReview);
  router.delete('/:id', reviewController.deleteMyReview);

  return router;
};
