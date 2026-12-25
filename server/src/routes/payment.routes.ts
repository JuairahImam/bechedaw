import { Router } from 'express';

import { getPaymentGateways } from '../services/payment.service.js';
import * as paymentController from '../controllers/payment.controller.js';
import {
  authenticateJWT,
  rejectBannedUser,
  requireApprovedSeller,
} from '../middlewares/authorize.js';
import { createRateLimiter } from '../middlewares/rate-limit.js';

export const createPaymentRouter = (): Router => {
  const router = Router();
  const initiateLimiter = createRateLimiter({ windowMs: 60_000, max: 15 });

  router.get('/gateways', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({ success: true, data: { gateways: getPaymentGateways() } });
  });

  // Provider callbacks/webhooks (verified cryptographically or via provider validation API).
  router.post('/stripe/webhook', paymentController.stripeWebhook);
  // SSLCommerz sends IPN via POST and browser result redirects via GET.
  router.post('/sslcommerz/callback', paymentController.sslcommerzCallback);
  router.get('/sslcommerz/callback', paymentController.sslcommerzCallback);

  // Authenticated buyer/seller endpoints.
  router.use(authenticateJWT, rejectBannedUser);

  router.post('/initiate', initiateLimiter, paymentController.initiatePayment);
  router.post('/stripe/verify', paymentController.verifyStripeSession);
  router.get('/my', paymentController.listMyPayments);
  router.get('/seller', requireApprovedSeller, paymentController.listSellerPayments);
  router.get('/order/:orderId', paymentController.listOrderPayments);
  router.get('/:id/receipt', paymentController.getReceipt);

  return router;
};
