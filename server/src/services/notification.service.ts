import type { ClientSession } from 'mongoose';

import { notFound } from '../lib/http-error.js';
import {
  NotificationModel,
  type NotificationDocument,
  type NotificationType,
} from '../models/notification.model.js';
import { paginationMeta } from './listing.service.js';

export interface NotificationInput {
  recipientId: string;
  type: NotificationType;
  title: string;
  message: string;
  link?: string;
}

type NotificationDoc = NotificationDocument & { _id: unknown };

const toView = (doc: NotificationDoc) => ({
  id: String(doc._id),
  type: doc.type,
  title: doc.title,
  message: doc.message,
  ...(doc.link ? { link: doc.link } : {}),
  isRead: doc.isRead,
  ...(doc.readAt ? { readAt: doc.readAt } : {}),
  createdAt: doc.createdAt,
});

/** Creates an in-app notification without leaking sensitive payloads. */
export const createNotification = async (
  input: NotificationInput,
  session?: ClientSession,
): Promise<void> => {
  await NotificationModel.create([{ ...input, isRead: false }], { session });
};

export const listMyNotifications = async (
  recipientId: string,
  options: { page: number; limit: number; unreadOnly?: boolean },
) => {
  const filter: Record<string, unknown> = { recipientId };
  if (options.unreadOnly) filter.isRead = false;

  const [docs, total, unreadCount] = await Promise.all([
    NotificationModel.find(filter)
      .sort({ createdAt: -1, _id: -1 })
      .skip((options.page - 1) * options.limit)
      .limit(options.limit)
      .lean()
      .exec(),
    NotificationModel.countDocuments(filter).exec(),
    NotificationModel.countDocuments({ recipientId, isRead: false }).exec(),
  ]);

  return {
    items: docs.map((doc) => toView(doc as unknown as NotificationDoc)),
    unreadCount,
    pagination: paginationMeta(options.page, options.limit, total),
  };
};

export const markNotificationRead = async (recipientId: string, id: string) => {
  const doc = await NotificationModel.findOneAndUpdate(
    { _id: id, recipientId },
    { $set: { isRead: true, readAt: new Date() } },
    { returnDocument: 'after' },
  )
    .lean()
    .exec();

  if (!doc) throw notFound('Notification not found');
  return toView(doc as unknown as NotificationDoc);
};

export const markAllNotificationsRead = async (recipientId: string) => {
  const result = await NotificationModel.updateMany(
    { recipientId, isRead: false },
    { $set: { isRead: true, readAt: new Date() } },
  ).exec();

  return { updatedCount: result.modifiedCount };
};

export const deleteNotification = async (recipientId: string, id: string) => {
  const result = await NotificationModel.deleteOne({ _id: id, recipientId }).exec();
  if (result.deletedCount === 0) throw notFound('Notification not found');
  return { id, deleted: true };
};
