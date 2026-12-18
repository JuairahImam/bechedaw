import { Schema, model, type Model, type Types } from 'mongoose';

import { baseSchemaOptions } from './schema-options.js';

export interface WishlistDocument {
  user: Types.ObjectId;
  listing: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const wishlistSchema = new Schema<WishlistDocument>(
  {
    user: { type: Schema.Types.ObjectId, ref: 'AuthUser', required: true },
    listing: { type: Schema.Types.ObjectId, ref: 'Listing', required: true },
  },
  { ...baseSchemaOptions, collection: 'wishlists' },
);

wishlistSchema.index({ user: 1, listing: 1 }, { unique: true });
wishlistSchema.index({ user: 1, createdAt: -1 });

export const WishlistModel: Model<WishlistDocument> = model<WishlistDocument>(
  'Wishlist',
  wishlistSchema,
);
