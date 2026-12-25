import { Schema, model, type Model } from 'mongoose';

import { baseSchemaOptions } from './schema-options.js';
import { ROLES, SELLER_STATUSES, type Role, type SellerStatus } from '../types/domain.js';

/**
 * Read model for the Better Auth `user` collection. Better Auth remains the
 * sole writer of credential fields; this model owns authorization fields,
 * profile fields and the indexes that support authorization queries.
 */
export interface UserDocument {
  /** Better Auth ids are strings; typed as unknown to bridge Mongoose's ObjectId default. */
  _id?: unknown;
  role: Role;
  sellerStatus: SellerStatus;
  isBanned: boolean;
  isVerified: boolean;
  credentialsRevokedAt?: Date;
  email?: string;
  name?: string;
  profileImage?: string | null;
  phone?: string | null;
  address?: string | null;
  businessName?: string | null;
  businessDescription?: string | null;
}

const userSchema = new Schema<UserDocument>(
  {
    role: { type: String, enum: ROLES, default: 'USER', index: true },
    sellerStatus: { type: String, enum: SELLER_STATUSES, default: 'NOT_APPLIED', index: true },
    isBanned: { type: Boolean, default: false, index: true },
    isVerified: { type: Boolean, default: false },
    credentialsRevokedAt: { type: Date },
    profileImage: { type: String, default: null, trim: true, maxlength: 2048 },
    phone: { type: String, default: null, trim: true, maxlength: 30 },
    address: { type: String, default: null, trim: true, maxlength: 300 },
    businessName: { type: String, default: null, trim: true, maxlength: 100 },
    businessDescription: { type: String, default: null, trim: true, maxlength: 1000 },
  },
  { ...baseSchemaOptions, collection: 'user', strict: false },
);

export const UserModel: Model<UserDocument> = model<UserDocument>(
  'AuthUser',
  userSchema,
);
