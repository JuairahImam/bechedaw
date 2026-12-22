import { Router } from 'express';

import * as adminPaymentController from '../controllers/admin-payment.controller.js';

/** Mounted behind authenticateJWT + rejectBannedUser + authorize('ADMIN'). */
export const createAdminTransactionRouter = (): Router => {
  const router = Router();

  router.get('/', adminPaymentController.listTransactions);
  router.get('/:id', adminPaymentController.getTransaction);
  router.post('/:id/refund', adminPaymentController.refundTransaction);

  return router;
};
