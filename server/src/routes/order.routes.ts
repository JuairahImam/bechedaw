import { Router } from 'express';

import * as orderController from '../controllers/order.controller.js';
import {
  authenticateJWT,
  rejectBannedUser,
  requireApprovedSeller,
} from '../middlewares/authorize.js';

export const createOrderRouter = (): Router => {
  const router = Router();

  router.use(authenticateJWT, rejectBannedUser);

  router.post('/', orderController.createOrder);
  router.get('/my', orderController.listMyOrders);
  router.get('/sales', requireApprovedSeller, orderController.listSellerOrders);

  router.get('/:id', orderController.getOrder);
  router.patch('/:id/cancel', orderController.cancelOrder);
  router.patch('/:id/ship', requireApprovedSeller, orderController.shipOrder);
  router.patch('/:id/deliver', orderController.deliverOrder);
  router.patch('/:id/status', orderController.updateOrderStatus);

  return router;
};
