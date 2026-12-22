import type { Request, Response } from 'express';

import { asyncHandler } from '../lib/async-handler.js';
import { currentUserId } from '../lib/current-user.js';
import * as reviewService from '../services/review.service.js';
import {
  parseAdminReviewQuery,
  parseUpdateReviewStatus,
} from '../validation/review.schemas.js';
import { parseObjectId } from '../validation/schemas.js';

export const listReviews = asyncHandler(async (req: Request, res: Response) => {
  const query = parseAdminReviewQuery(req.query);
  const result = await reviewService.listAdminReviews(query);

  res.status(200).json({ success: true, data: result });
});

export const updateStatus = asyncHandler(async (req: Request, res: Response) => {
  const { status, note } = parseUpdateReviewStatus(req.body);
  const review = await reviewService.updateReviewStatus(
    parseObjectId(req.params.id),
    currentUserId(req),
    status,
    note,
  );

  res.status(200).json({ success: true, data: { review } });
});

export const deleteReview = asyncHandler(async (req: Request, res: Response) => {
  const result = await reviewService.adminDeleteReview(
    parseObjectId(req.params.id),
    currentUserId(req),
  );

  res.status(200).json({ success: true, data: result });
});
