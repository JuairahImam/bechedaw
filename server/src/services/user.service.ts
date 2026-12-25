import type { ClientSession } from 'mongoose';

import { notFound } from '../lib/http-error.js';
import { paginationMeta } from '../lib/pagination.js';
import { UserModel, type UserDocument } from '../models/user.model.js';
import type { Role, SafeProfile, SafeUser, SellerStatus } from '../types/domain.js';

export interface UserPatch {
  role?: Role;
  sellerStatus?: SellerStatus;
  isBanned?: boolean;
  isVerified?: boolean;
  businessName?: string;
  businessDescription?: string;
}

export interface ProfilePatch {
  name?: string;
  email?: string;
  profileImage?: string | null;
  phone?: string | null;
  address?: string | null;
  businessName?: string | null;
  businessDescription?: string | null;
}

const toSafeUser = (doc: Partial<UserDocument> & { _id: unknown }): SafeUser => ({
  id: String(doc._id),
  email: doc.email ?? '',
  name: doc.name ?? null,
  role: doc.role ?? 'USER',
  sellerStatus: doc.sellerStatus ?? 'NOT_APPLIED',
  isBanned: doc.isBanned ?? false,
  isVerified: doc.isVerified ?? false,
});

const toSafeProfile = (doc: Partial<UserDocument> & { _id: unknown }): SafeProfile => {
  const role = doc.role ?? 'USER';
  const sellerStatus = doc.sellerStatus ?? 'NOT_APPLIED';
  const isSellerContext = role === 'SELLER' || sellerStatus === 'PENDING';

  return {
    id: String(doc._id),
    name: doc.name ?? null,
    email: doc.email ?? '',
    role,
    sellerStatus,
    profileImage: doc.profileImage ?? null,
    phone: doc.phone ?? null,
    address: doc.address ?? null,
    ...(isSellerContext
      ? {
          businessName: doc.businessName ?? null,
          businessDescription: doc.businessDescription ?? null,
        }
      : {}),
  };
};

/** Reads live authorization state. Missing fields on legacy docs get safe defaults. */
export const getUserById = async (id: string, session?: ClientSession): Promise<SafeUser> => {
  const doc = await UserModel.findOne({ _id: id }, null, { session }).lean().exec();
  if (!doc) throw notFound('User not found');
  return toSafeUser(doc as Partial<UserDocument> & { _id: unknown });
};

export const getProfileById = async (id: string): Promise<SafeProfile> => {
  const doc = await UserModel.findById(id).lean().exec();
  if (!doc) throw notFound('User not found');
  return toSafeProfile(doc as Partial<UserDocument> & { _id: unknown });
};

export const updateUser = async (
  id: string,
  patch: UserPatch,
  session?: ClientSession,
): Promise<SafeUser> => {
  await UserModel.updateOne({ _id: id }, { $set: patch }, { session });
  return getUserById(id, session);
};

/** Writes only explicitly allowed profile fields to the Better Auth user document. */
export const updateProfile = async (
  id: string,
  patch: ProfilePatch,
): Promise<SafeProfile> => {
  const set: Record<string, unknown> = {};
  const unset: Record<string, 1> = {};

  for (const [key, value] of Object.entries(patch)) {
    if (value === undefined) continue;
    if (value === null) unset[key] = 1;
    else set[key] = value;
  }

  const update: Record<string, unknown> = {};
  if (Object.keys(set).length > 0) update.$set = set;
  if (Object.keys(unset).length > 0) update.$unset = unset;

  if (Object.keys(update).length > 0) {
    await UserModel.updateOne({ _id: id }, update);
  }

  return getProfileById(id);
};

export interface UserListFilter {
  search?: string;
  role?: Role;
  sellerStatus?: SellerStatus;
  page?: number;
  limit?: number;
}

export const listUsers = async (filter: UserListFilter = {}) => {
  const page = filter.page ?? 1;
  const limit = filter.limit ?? 20;
  const query: Record<string, unknown> = {};
  if (filter.role) query.role = filter.role;
  if (filter.sellerStatus) query.sellerStatus = filter.sellerStatus;
  if (filter.search) {
    const escaped = filter.search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const pattern = new RegExp(escaped, 'i');
    query.$or = [{ name: pattern }, { email: pattern }, { businessName: pattern }];
  }

  const [docs, total] = await Promise.all([
    UserModel.find(query)
      .sort({ createdAt: -1, _id: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean()
      .exec(),
    UserModel.countDocuments(query).exec(),
  ]);

  return {
    users: docs.map((doc) => toSafeUser(doc as Partial<UserDocument> & { _id: unknown })),
    pagination: paginationMeta(page, limit, total),
  };
};
