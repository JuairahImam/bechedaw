import type { Request, Response } from 'express';

import { asyncHandler } from '../lib/async-handler.js';
import { currentUserId } from '../lib/current-user.js';
import * as analyticsService from '../services/analytics.service.js';

export const getUserAnalytics = asyncHandler(async (req: Request, res: Response) => {
  const analytics = await analyticsService.getUserAnalytics(currentUserId(req));
  res.status(200).json({ success: true, data: analytics });
});

export const getSellerAnalytics = asyncHandler(async (req: Request, res: Response) => {
  const analytics = await analyticsService.getSellerAnalytics(currentUserId(req));
  res.status(200).json({ success: true, data: analytics });
});

export const getAdminAnalytics = asyncHandler(async (_req: Request, res: Response) => {
  const analytics = await analyticsService.getAdminAnalytics();
  res.status(200).json({ success: true, data: analytics });
});
