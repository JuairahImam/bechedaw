import type { Request, Response } from 'express';

import { asyncHandler } from '../lib/async-handler.js';
import { currentUserId } from '../lib/current-user.js';
import * as listingService from '../services/listing.service.js';
import {
  parseFeatureListing,
  parseModerationNote,
  parseModerationQuery,
  parseRejection,
} from '../validation/listing.schemas.js';
import { parseObjectId } from '../validation/schemas.js';

export const listListings = asyncHandler(async (req: Request, res: Response) => {
  const { status, ...pagination } = parseModerationQuery(req.query);
  const result = await listingService.listForModeration(pagination, status);

  res.status(200).json({ success: true, data: result });
});

export const getListing = asyncHandler(async (req: Request, res: Response) => {
  const listing = await listingService.getForModeration(parseObjectId(req.params.id));

  res.status(200).json({ success: true, data: { listing } });
});

export const approveListing = asyncHandler(async (req: Request, res: Response) => {
  const note = parseModerationNote(req.body).note;
  const listing = await listingService.approveListing(
    parseObjectId(req.params.id),
    currentUserId(req),
    note,
  );

  res.status(200).json({ success: true, data: { listing } });
});

export const rejectListing = asyncHandler(async (req: Request, res: Response) => {
  const { reason } = parseRejection(req.body);
  const listing = await listingService.rejectListing(parseObjectId(req.params.id), currentUserId(req), reason);

  res.status(200).json({ success: true, data: { listing } });
});

export const featureListing = asyncHandler(async (req: Request, res: Response) => {
  const { isFeatured } = parseFeatureListing(req.body);
  const listing = await listingService.setListingFeatured(
    parseObjectId(req.params.id),
    currentUserId(req),
    isFeatured,
  );

  res.status(200).json({ success: true, data: { listing } });
});

export const removeListing = asyncHandler(async (req: Request, res: Response) => {
  const note = parseModerationNote(req.body).note;
  const listing = await listingService.adminRemoveListing(
    parseObjectId(req.params.id),
    currentUserId(req),
    note,
  );

  res.status(200).json({ success: true, data: { listing } });
});
