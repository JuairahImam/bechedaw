import type { Request, Response } from 'express';

import { asyncHandler } from '../lib/async-handler.js';
import { currentUserId } from '../lib/current-user.js';
import * as reviewService from '../services/review.service.js';
import {
  parseCreateReview,
  parseReviewQuery,
  parseUpdateReview,
} from '../validation/review.schemas.js';
import { parseObjectId } from '../validation/schemas.js';

export const listTestimonials = asyncHandler(async (req: Request, res: Response) => {
  const limit = Number(req.query.limit ?? 6);
  const items = await reviewService.listTestimonials(Number.isFinite(limit) ? limit : 6);

  res.status(200).json({ success: true, data: { items } });
});

export const listListingReviews = asyncHandler(async (req: Request, res: Response) => {
  const query = parseReviewQuery(req.query);
  const result = await reviewService.listListingReviews(parseObjectId(req.params.listingId), query);

  res.status(200).json({ success: true, data: result });
});

export const listSellerReviews = asyncHandler(async (req: Request, res: Response) => {
  const query = parseReviewQuery(req.query);
  const result = await reviewService.listSellerReviews(parseObjectId(req.params.sellerId), query);

  res.status(200).json({ success: true, data: result });
});

export const listMyReviews = asyncHandler(async (req: Request, res: Response) => {
  const query = parseReviewQuery(req.query);
  const result = await reviewService.listMyReviews(currentUserId(req), query);

  res.status(200).json({ success: true, data: result });
});

export const createReview = asyncHandler(async (req: Request, res: Response) => {
  const input = parseCreateReview(req.body);
  const review = await reviewService.createReview(currentUserId(req), input);

  res.status(201).json({ success: true, data: { review } });
});

export const updateMyReview = asyncHandler(async (req: Request, res: Response) => {
  const patch = parseUpdateReview(req.body);
  const review = await reviewService.updateMyReview(
    parseObjectId(req.params.id),
    currentUserId(req),
    patch,
  );

  res.status(200).json({ success: true, data: { review } });
});

export const deleteMyReview = asyncHandler(async (req: Request, res: Response) => {
  const result = await reviewService.deleteMyReview(
    parseObjectId(req.params.id),
    currentUserId(req),
  );

  res.status(200).json({ success: true, data: result });
});
