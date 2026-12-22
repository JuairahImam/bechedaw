import { z } from 'zod';

import { paginationSchema } from './listing.schemas.js';
import { objectIdSchema, parseOrThrow } from './schemas.js';

/** Wishlist ownership and listing target are never taken from the request body. */
export const wishlistEmptyBodySchema = z.object({}).strict();

export const parseWishlistListingId = (value: unknown): string =>
  parseOrThrow(objectIdSchema, value);

export const parseWishlistQuery = (input: unknown) => parseOrThrow(paginationSchema, input ?? {});

export const parseWishlistEmptyBody = (input: unknown) =>
  parseOrThrow(wishlistEmptyBodySchema, input ?? {});
