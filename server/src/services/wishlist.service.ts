import { Types } from 'mongoose';
import type { z } from 'zod';

import { conflict, notFound } from '../lib/http-error.js';
import { ListingModel } from '../models/listing.model.js';
import { WishlistModel } from '../models/wishlist.model.js';
import type { paginationSchema } from '../validation/listing.schemas.js';
import {
  LISTING_PUBLIC_FILTER,
  paginationMeta,
  safeProjection,
  toPublicListingView,
  type ListingViewDoc,
} from './listing.service.js';

type Pagination = z.infer<typeof paginationSchema>;

const toEntryView = (doc: ListingViewDoc, wishlistedAt: Date) => ({
  ...toPublicListingView(doc),
  wishlistedAt,
});

const loadEligibleListing = async (listingId: string): Promise<ListingViewDoc | null> => {
  const doc = await ListingModel.findOne({ _id: new Types.ObjectId(listingId), ...LISTING_PUBLIC_FILTER })
    .select(safeProjection)
    .populate('seller', 'name')
    .populate('category', 'name slug')
    .lean()
    .exec();
  return doc ? (doc as unknown as ListingViewDoc) : null;
};

const isDuplicateKeyError = (error: unknown): boolean => {
  if (typeof error !== 'object' || error === null) return false;
  const candidate = error as { code?: number; writeErrors?: Array<{ code?: number }> };
  return candidate.code === 11000 || (candidate.writeErrors ?? []).some((e) => e.code === 11000);
};

/**
 * Two constant-cost queries (wishlist entries + one `$in` listing lookup with
 * fixed populates), avoiding N+1 queries per wishlist item.
 * Stale references to non-public listings are excluded from results and counted
 * in `unavailableCount` rather than leaking or breaking pagination.
 */
export const getWishlist = async (userId: string, query: Pagination) => {
  const entries = await WishlistModel.find({ user: new Types.ObjectId(userId) })
    .select('listing createdAt')
    .sort({ createdAt: -1, _id: -1 })
    .lean()
    .exec();

  const listingIds = entries.map((entry) => entry.listing);
  const listings =
    listingIds.length > 0
      ? await ListingModel.find({ _id: { $in: listingIds }, ...LISTING_PUBLIC_FILTER })
          .select(safeProjection)
          .populate('seller', 'name')
          .populate('category', 'name slug')
          .lean()
          .exec()
      : [];

  const byId = new Map<string, ListingViewDoc>(
    listings.map((listing) => [String(listing._id), listing as unknown as ListingViewDoc]),
  );
  const visible = entries
    .map((entry) => ({
      createdAt: entry.createdAt,
      listing: byId.get(String(entry.listing)),
    }))
    .filter(
      (entry): entry is { createdAt: Date; listing: ListingViewDoc } => entry.listing !== undefined,
    );

  const unavailableCount = entries.length - visible.length;
  const total = visible.length;
  const start = (query.page - 1) * query.limit;
  const pageEntries = visible.slice(start, start + query.limit);

  return {
    items: pageEntries.map((entry) => toEntryView(entry.listing, entry.createdAt)),
    pagination: paginationMeta(query.page, query.limit, total),
    unavailableCount,
  };
};

/**
 * Single atomic insert guarded by the unique `{ user, listing }` index;
 * concurrent duplicate requests cannot create two entries.
 */
export const addToWishlist = async (userId: string, listingId: string) => {
  const listing = await loadEligibleListing(listingId);
  if (!listing) throw notFound('Listing not found or unavailable', 'LISTING_NOT_ELIGIBLE');

  const user = new Types.ObjectId(userId);
  const listingObjectId = new Types.ObjectId(listingId);

  let entry;
  try {
    entry = await new WishlistModel({ user, listing: listingObjectId }).save();
  } catch (error) {
    if (isDuplicateKeyError(error)) {
      throw conflict('Listing is already in your wishlist', 'ALREADY_WISHLISTED');
    }
    throw error;
  }

  return toEntryView(listing, entry.createdAt);
};

export const removeFromWishlist = async (userId: string, listingId: string) => {
  const result = await WishlistModel.deleteOne({
    user: new Types.ObjectId(userId),
    listing: new Types.ObjectId(listingId),
  }).exec();

  if (result.deletedCount === 0) {
    throw notFound('Listing is not in your wishlist', 'WISHLIST_ENTRY_NOT_FOUND');
  }

  return { listingId, removed: true };
};

export const clearWishlist = async (userId: string) => {
  const result = await WishlistModel.deleteMany({ user: new Types.ObjectId(userId) }).exec();
  return { deletedCount: result.deletedCount };
};
