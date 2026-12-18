import { Schema, model, type Model } from 'mongoose';

import { baseSchemaOptions } from './schema-options.js';
import { SELLER_STATUSES, type SellerStatus } from '../types/domain.js';

export interface SellerApplicationDocument {
  userId: string;
  status: SellerStatus;
  statement?: string;
  decidedAt?: Date;
  decidedBy?: string;
  decisionNote?: string;
  suspendedAt?: Date;
  suspendedBy?: string;
  restoredAt?: Date;
  restoredBy?: string;
  createdAt: Date;
  updatedAt: Date;
}

const sellerApplicationSchema = new Schema<SellerApplicationDocument>(
  {
    userId: { type: String, required: true },
    status: { type: String, enum: SELLER_STATUSES, default: 'PENDING', required: true },
    statement: { type: String, maxlength: 1000 },
    decidedAt: { type: Date },
    decidedBy: { type: String },
    decisionNote: { type: String, maxlength: 500 },
    suspendedAt: { type: Date },
    suspendedBy: { type: String },
    restoredAt: { type: Date },
    restoredBy: { type: String },
  },
  { ...baseSchemaOptions, collection: 'sellerapplications' },
);

// Only one pending application per user; historical applications remain readable.
sellerApplicationSchema.index({ userId: 1, status: 1 });
sellerApplicationSchema.index(
  { userId: 1 },
  { unique: true, partialFilterExpression: { status: 'PENDING' } },
);
sellerApplicationSchema.index({ status: 1, createdAt: -1 });

export const SellerApplicationModel: Model<SellerApplicationDocument> = model<SellerApplicationDocument>(
  'SellerApplication',
  sellerApplicationSchema,
);
