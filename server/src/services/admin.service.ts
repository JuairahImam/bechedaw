import { conflict, forbidden } from '../lib/http-error.js';
import { withTransaction } from '../lib/transaction.js';
import { SellerApplicationModel } from '../models/seller-application.model.js';
import type { SafeUser } from '../types/domain.js';
import { recordAudit } from './audit.service.js';
import { createNotification } from './notification.service.js';
import { getUserById, listUsers, updateUser } from './user.service.js';

export const listManagedUsers = async (): Promise<SafeUser[]> => listUsers();

export const getManagedUser = async (userId: string): Promise<SafeUser> => getUserById(userId);

export const banUser = async (
  userId: string,
  adminId: string,
  reason?: string,
): Promise<SafeUser> =>
  withTransaction(async (session) => {
    if (userId === adminId) throw forbidden('Cannot ban yourself', 'SELF_BAN');

    const user = await getUserById(userId, session);
    if (user.isBanned) throw conflict('User is already banned', 'ALREADY_BANNED');

    const updated = await updateUser(userId, { isBanned: true }, session);
    await recordAudit(
      { actorId: adminId, action: 'USER_BANNED', targetType: 'user', targetId: userId, note: reason },
      session,
    );
    return updated;
  });

export const unbanUser = async (userId: string, adminId: string): Promise<SafeUser> =>
  withTransaction(async (session) => {
    const user = await getUserById(userId, session);
    if (!user.isBanned) throw conflict('User is not banned', 'NOT_BANNED');

    const updated = await updateUser(userId, { isBanned: false }, session);
    await recordAudit(
      { actorId: adminId, action: 'USER_UNBANNED', targetType: 'user', targetId: userId },
      session,
    );
    return updated;
  });

/** Grants SELLER directly; ADMIN can never be assigned through an endpoint. */
export const promoteToSeller = async (userId: string, adminId: string): Promise<SafeUser> =>
  withTransaction(async (session) => {
    const user = await getUserById(userId, session);
    if (user.isBanned) throw forbidden('Cannot promote a banned user', 'USER_BANNED');

    const latest = await SellerApplicationModel.findOne({ userId }, null, { session })
      .sort({ createdAt: -1 })
      .lean()
      .exec();

    const decision = { status: 'APPROVED', decidedAt: new Date(), decidedBy: adminId } as const;
    if (latest) {
      await SellerApplicationModel.updateOne({ _id: latest._id }, { $set: decision }, { session });
    } else {
      await SellerApplicationModel.create([{ userId, ...decision }], { session });
    }

    const updated = await updateUser(
      userId,
      { role: 'SELLER', sellerStatus: 'APPROVED' },
      session,
    );
    await recordAudit(
      {
        actorId: adminId,
        action: 'USER_PROMOTED_TO_SELLER',
        targetType: 'user',
        targetId: userId,
      },
      session,
    );
    await createNotification(
      {
        recipientId: userId,
        type: 'SELLER_APPLICATION_APPROVED',
        title: 'Promoted to Verified Seller',
        message: 'An administrator promoted your account to an approved seller. You can now list products.',
        link: '/dashboard/seller',
      },
      session,
    );
    return updated;
  });
