import type { Request, Response } from 'express';

import { asyncHandler } from '../lib/async-handler.js';
import { currentUserId } from '../lib/current-user.js';
import * as listingService from '../services/listing.service.js';
import {
  parseCreateListing,
  parsePagination,
  parseSearchQuery,
  parseUpdateListing,
} from '../validation/listing.schemas.js';
import { parseObjectId } from '../validation/schemas.js';

export const createListing = asyncHandler(async (req: Request, res: Response) => {
  const input = parseCreateListing(req.body);
  const listing = await listingService.createListing(currentUserId(req), input);

  res.status(201).json({ success: true, data: { listing } });
});

export const listMyListings = asyncHandler(async (req: Request, res: Response) => {
  const result = await listingService.listMyListings(currentUserId(req), parsePagination(req.query));

  res.status(200).json({ success: true, data: result });
});

export const getMyListing = asyncHandler(async (req: Request, res: Response) => {
  const listing = await listingService.getMyListing(parseObjectId(req.params.id), currentUserId(req));

  res.status(200).json({ success: true, data: { listing } });
});

export const updateMyListing = asyncHandler(async (req: Request, res: Response) => {
  const input = parseUpdateListing(req.body);
  const listing = await listingService.updateMyListing(
    parseObjectId(req.params.id),
    currentUserId(req),
    input,
  );

  res.status(200).json({ success: true, data: { listing } });
});

export const archiveMyListing = asyncHandler(async (req: Request, res: Response) => {
  const listing = await listingService.archiveMyListing(parseObjectId(req.params.id), currentUserId(req));

  res.status(200).json({ success: true, data: { listing } });
});

export const listPublicListings = asyncHandler(async (req: Request, res: Response) => {
  const result = await listingService.listPublicListings(parseSearchQuery(req.query));

  res.status(200).json({ success: true, data: result });
});

export const getListingStats = asyncHandler(async (_req: Request, res: Response) => {
  const stats = await listingService.getListingStats();

  res.status(200).json({ success: true, data: { stats } });
});

export const getPublicListing = asyncHandler(async (req: Request, res: Response) => {
  const listing = await listingService.getPublicListing(parseObjectId(req.params.id));

  res.status(200).json({ success: true, data: { listing } });
});

export const requestListingFeature = asyncHandler(async (req: Request, res: Response) => {
  const listing = await listingService.requestListingFeature(parseObjectId(req.params.id), currentUserId(req));
  res.status(200).json({ success: true, data: { listing } });
});
