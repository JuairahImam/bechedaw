import type { Request, Response } from 'express';

import { asyncHandler } from '../lib/async-handler.js';
import { currentUserId } from '../lib/current-user.js';
import * as wishlistService from '../services/wishlist.service.js';
import {
  parseWishlistEmptyBody,
  parseWishlistListingId,
  parseWishlistQuery,
} from '../validation/wishlist.schemas.js';

export const getWishlist = asyncHandler(async (req: Request, res: Response) => {
  const result = await wishlistService.getWishlist(
    currentUserId(req),
    parseWishlistQuery(req.query),
  );
  res.status(200).json({ success: true, data: result });
});

export const addToWishlist = asyncHandler(async (req: Request, res: Response) => {
  parseWishlistEmptyBody(req.body);
  const item = await wishlistService.addToWishlist(
    currentUserId(req),
    parseWishlistListingId(req.params.listingId),
  );
  res.status(201).json({ success: true, data: { item } });
});

export const removeFromWishlist = asyncHandler(async (req: Request, res: Response) => {
  parseWishlistEmptyBody(req.body);
  const result = await wishlistService.removeFromWishlist(
    currentUserId(req),
    parseWishlistListingId(req.params.listingId),
  );
  res.status(200).json({ success: true, data: result });
});

export const clearWishlist = asyncHandler(async (req: Request, res: Response) => {
  parseWishlistEmptyBody(req.body);
  const result = await wishlistService.clearWishlist(currentUserId(req));
  res.status(200).json({ success: true, data: result });
});
