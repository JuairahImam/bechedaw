import { Schema, model, type Model, type Types } from 'mongoose';

import { imageMetadataSchema } from './image.schema.js';
import { baseSchemaOptions } from './schema-options.js';
import {
  LISTING_CONDITIONS,
  LISTING_STATUSES,
  type ListingCondition,
  type ListingStatus,
  type ListingLocation,
  type MoneyMinorUnits,
} from '../types/domain.js';

export interface ListingDocument {
  seller: Types.ObjectId;
  title: string;
  slug: string;
  description: string;
  category: Types.ObjectId;
  price: MoneyMinorUnits;
  originalPrice?: MoneyMinorUnits;
  condition: ListingCondition;
  images: Array<{ url: string; publicId?: string; alt?: string; sortOrder: number }>;
  location: ListingLocation;
  status: ListingStatus;
  rejectionReason?: string;
  moderatedBy?: Types.ObjectId;
  moderatedAt?: Date;
  moderationNote?: string;
  isAvailable: boolean;
  isFeatured: boolean;
  featureRequestedAt?: Date;
  /** Reserved units remaining; legacy listings without this field are treated as 1. */
  stockQuantity: number;
  viewCount: number;
  createdAt: Date;
  updatedAt: Date;
}

const locationSchema = new Schema<ListingLocation>(
  {
    division: { type: String, required: true, trim: true, maxlength: 100 },
    district: { type: String, required: true, trim: true, maxlength: 100 },
    area: { type: String, required: true, trim: true, maxlength: 150 },
    address: { type: String, trim: true, maxlength: 300 },
  },
  { _id: false },
);

const listingSchema = new Schema<ListingDocument>(
  {
    seller: { type: Schema.Types.ObjectId, ref: 'AuthUser', required: true, index: true },
    title: { type: String, required: true, trim: true, minlength: 5, maxlength: 150 },
    slug: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      match: /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
    },
    description: { type: String, required: true, trim: true, minlength: 10, maxlength: 5000 },
    category: { type: Schema.Types.ObjectId, ref: 'Category', required: true, index: true },
    price: { type: Number, required: true, min: 1, validate: Number.isInteger },
    originalPrice: { type: Number, min: 1, validate: Number.isInteger },
    condition: { type: String, enum: LISTING_CONDITIONS, required: true },
    images: { type: [imageMetadataSchema], default: [] },
    location: { type: locationSchema, required: true },
    status: { type: String, enum: LISTING_STATUSES, default: 'PENDING', required: true },
    rejectionReason: { type: String, trim: true, maxlength: 500 },
    moderatedBy: { type: Schema.Types.ObjectId, ref: 'AuthUser' },
    moderatedAt: { type: Date },
    moderationNote: { type: String, trim: true, maxlength: 500 },
    isAvailable: { type: Boolean, default: true },
    isFeatured: { type: Boolean, default: false, index: true },
    featureRequestedAt: { type: Date },
    stockQuantity: {
      type: Number,
      default: 1,
      min: 0,
      max: 100000,
      validate: Number.isInteger,
    },
    viewCount: { type: Number, default: 0, min: 0, validate: Number.isInteger },
  },
  { ...baseSchemaOptions, collection: 'listings' },
);

listingSchema.pre('validate', function () {
  if (this.originalPrice !== undefined && this.originalPrice !== null && this.originalPrice < this.price) {
    throw new Error('originalPrice must be greater than or equal to price');
  }
});

listingSchema.index({ slug: 1 });
listingSchema.index({ status: 1, isAvailable: 1, createdAt: -1 });
listingSchema.index({ category: 1, status: 1, isAvailable: 1 });
listingSchema.index({ seller: 1, status: 1 });
listingSchema.index({ price: 1, status: 1 });
listingSchema.index({ createdAt: -1 });

export const ListingModel: Model<ListingDocument> = model<ListingDocument>(
  'Listing',
  listingSchema,
);
