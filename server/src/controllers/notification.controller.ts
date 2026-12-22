import type { Request, Response } from 'express';

import { asyncHandler } from '../lib/async-handler.js';
import { currentUserId } from '../lib/current-user.js';
import * as notificationService from '../services/notification.service.js';
import { parseNotificationQuery } from '../validation/notification.schemas.js';
import { parseObjectId } from '../validation/schemas.js';

export const listMyNotifications = asyncHandler(async (req: Request, res: Response) => {
  const query = parseNotificationQuery(req.query);
  const result = await notificationService.listMyNotifications(currentUserId(req), query);

  res.status(200).json({ success: true, data: result });
});

export const markRead = asyncHandler(async (req: Request, res: Response) => {
  const notification = await notificationService.markNotificationRead(
    currentUserId(req),
    parseObjectId(req.params.id),
  );

  res.status(200).json({ success: true, data: { notification } });
});

export const markAllRead = asyncHandler(async (req: Request, res: Response) => {
  const result = await notificationService.markAllNotificationsRead(currentUserId(req));

  res.status(200).json({ success: true, data: result });
});

export const removeNotification = asyncHandler(async (req: Request, res: Response) => {
  const result = await notificationService.deleteNotification(
    currentUserId(req),
    parseObjectId(req.params.id),
  );

  res.status(200).json({ success: true, data: result });
});
