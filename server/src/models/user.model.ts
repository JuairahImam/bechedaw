import { Schema, model, type Model } from 'mongoose';

import { baseSchemaOptions } from './schema-options.js';
import { ROLES, SELLER_STATUSES, type Role, type SellerStatus } from '../types/domain.js';

/**
 * Read model for the Better Auth `user` collection. Better Auth remains the
 * sole writer of credential fields; this model only owns authorization fields
 * and the indexes that support authorization queries.
 */
export interface UserDocument {
  /** Better Auth ids are strings; typed as unknown to bridge Mongoose's ObjectId default. */
  _id?: unknown;
  role: Role;
  sellerStatus: SellerStatus;
  isBanned: boolean;
  isVerified: boolean;
  email?: string;
  name?: string;
}

const userSchema = new Schema<UserDocument>(
  {
    role: { type: String, enum: ROLES, default: 'USER', index: true },
    sellerStatus: { type: String, enum: SELLER_STATUSES, default: 'NOT_APPLIED', index: true },
    isBanned: { type: Boolean, default: false, index: true },
    isVerified: { type: Boolean, default: false },
  },
  { ...baseSchemaOptions, collection: 'user', strict: false },
);

export const UserModel: Model<UserDocument> = model<UserDocument>('AuthUser', userSchema);
