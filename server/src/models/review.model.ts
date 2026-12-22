import { Schema, model, type Model, type Types } from 'mongoose';

import { baseSchemaOptions } from './schema-options.js';
import { REVIEW_STATUSES, type ReviewStatus } from '../types/domain.js';

export interface ReviewDocument {
  order?: Types.ObjectId;
  listing: Types.ObjectId;
  reviewer: Types.ObjectId;
  seller: Types.ObjectId;
  rating: number;
  comment: string;
  status: ReviewStatus;
  createdAt: Date;
  updatedAt: Date;
}

const reviewSchema = new Schema<ReviewDocument>(
  {
    order: { type: Schema.Types.ObjectId, ref: 'Order' },
    listing: { type: Schema.Types.ObjectId, ref: 'Listing', required: true },
    reviewer: { type: Schema.Types.ObjectId, ref: 'AuthUser', required: true },
    seller: { type: Schema.Types.ObjectId, ref: 'AuthUser', required: true },
    rating: { type: Number, required: true, min: 1, max: 5, validate: Number.isInteger },
    comment: { type: String, required: true, trim: true, minlength: 2, maxlength: 2000 },
    status: { type: String, enum: REVIEW_STATUSES, default: 'PUBLISHED', required: true },
  },
  { ...baseSchemaOptions, collection: 'reviews' },
);

// One review per buyer per listing, and at most one review per order.
reviewSchema.index({ listing: 1, reviewer: 1 }, { unique: true });
reviewSchema.index(
  { order: 1 },
  { unique: true, partialFilterExpression: { order: { $exists: true, $type: 'objectId' } } },
);
reviewSchema.index({ listing: 1, status: 1 });
reviewSchema.index({ seller: 1, status: 1 });
reviewSchema.index({ reviewer: 1, createdAt: -1 });

export const ReviewModel: Model<ReviewDocument> = model<ReviewDocument>('Review', reviewSchema);
