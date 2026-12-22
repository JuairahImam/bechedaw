import { Router } from 'express';

import * as adminOrderController from '../controllers/admin-order.controller.js';

/** Mounted behind authenticateJWT + rejectBannedUser + authorize('ADMIN'). */
export const createAdminOrderRouter = (): Router => {
  const router = Router();

  router.get('/', adminOrderController.listOrders);
  router.get('/:id', adminOrderController.getOrder);
  router.patch('/:id/status', adminOrderController.updateStatus);
  router.patch('/:id/refund', adminOrderController.refundOrder);

  return router;
};
