import type { Request, Response } from 'express';

import { currentUserId } from '../lib/current-user.js';
import { asyncHandler } from '../lib/async-handler.js';
import * as sellerService from '../services/seller.service.js';
import { parseOrThrow, sellerApplySchema } from '../validation/schemas.js';

export const applyForSeller = asyncHandler(async (req: Request, res: Response) => {
  const body = parseOrThrow(sellerApplySchema, req.body ?? {});
  const application = await sellerService.applyForSeller(currentUserId(req), body);

  res.status(201).json({ success: true, data: { application } });
});

export const getMyApplication = asyncHandler(async (req: Request, res: Response) => {
  const application = await sellerService.getMyApplication(currentUserId(req));

  res.status(200).json({ success: true, data: { application } });
});

export const getSellerStatus = asyncHandler(async (req: Request, res: Response) => {
  res.status(200).json({ success: true, data: { user: req.currentUser } });
});

export const updateMyApplication = asyncHandler(async (req: Request, res: Response) => {
  const body = parseOrThrow(sellerApplySchema, req.body ?? {});
  const application = await sellerService.updatePendingApplication(currentUserId(req), body);
  res.status(200).json({ success: true, data: { application } });
});
