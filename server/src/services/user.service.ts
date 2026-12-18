import type { ClientSession } from 'mongoose';

import { notFound } from '../lib/http-error.js';
import { UserModel, type UserDocument } from '../models/user.model.js';
import type { Role, SafeUser, SellerStatus } from '../types/domain.js';

export interface UserPatch {
  role?: Role;
  sellerStatus?: SellerStatus;
  isBanned?: boolean;
  isVerified?: boolean;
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

/** Reads live authorization state. Missing fields on legacy docs get safe defaults. */
export const getUserById = async (id: string, session?: ClientSession): Promise<SafeUser> => {
  const doc = await UserModel.findOne({ _id: id }, null, { session }).lean().exec();
  if (!doc) throw notFound('User not found');
  return toSafeUser(doc as Partial<UserDocument> & { _id: unknown });
};

export const updateUser = async (
  id: string,
  patch: UserPatch,
  session?: ClientSession,
): Promise<SafeUser> => {
  await UserModel.updateOne({ _id: id }, { $set: patch }, { session });
  return getUserById(id, session);
};

export const listUsers = async (): Promise<SafeUser[]> => {
  const docs = await UserModel.find().lean().exec();
  return docs.map((doc) => toSafeUser(doc as Partial<UserDocument> & { _id: unknown }));
};
