import { Router } from 'express';

import * as notificationController from '../controllers/notification.controller.js';
import { authenticateJWT, rejectBannedUser } from '../middlewares/authorize.js';

export const createNotificationRouter = (): Router => {
  const router = Router();

  router.use(authenticateJWT, rejectBannedUser);

  router.get('/', notificationController.listMyNotifications);
  router.patch('/read-all', notificationController.markAllRead);
  router.patch('/:id/read', notificationController.markRead);
  router.delete('/:id', notificationController.removeNotification);

  return router;
};
