import { Schema, model, type Model } from 'mongoose';

import { baseSchemaOptions } from './schema-options.js';

export const NOTIFICATION_TYPES = [
  'SELLER_APPLICATION_APPROVED',
  'SELLER_APPLICATION_REJECTED',
  'SELLER_SUSPENDED',
  'SELLER_RESTORED',
  'LISTING_APPROVED',
  'LISTING_REJECTED',
  'LISTING_FEATURED',
  'ORDER_PLACED',
  'ORDER_STATUS_UPDATED',
  'PAYMENT_SUCCEEDED',
  'PAYMENT_REFUNDED',
  'REVIEW_RECEIVED',
] as const;

export type NotificationType = (typeof NOTIFICATION_TYPES)[number];

export interface NotificationDocument {
  recipientId: string;
  type: NotificationType;
  title: string;
  message: string;
  link?: string;
  isRead: boolean;
  readAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const notificationSchema = new Schema<NotificationDocument>(
  {
    recipientId: { type: String, required: true, trim: true },
    type: { type: String, enum: NOTIFICATION_TYPES, required: true },
    title: { type: String, required: true, trim: true, maxlength: 140 },
    message: { type: String, required: true, trim: true, maxlength: 600 },
    link: { type: String, trim: true, maxlength: 300 },
    isRead: { type: Boolean, default: false, required: true },
    readAt: { type: Date },
  },
  { ...baseSchemaOptions, collection: 'notifications' },
);

notificationSchema.index({ recipientId: 1, isRead: 1, createdAt: -1 });
notificationSchema.index({ recipientId: 1, createdAt: -1 });

export const NotificationModel: Model<NotificationDocument> = model<NotificationDocument>(
  'Notification',
  notificationSchema,
);
