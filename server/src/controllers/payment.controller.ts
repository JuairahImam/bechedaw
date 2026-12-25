import type { Request, Response } from 'express';

import { asyncHandler } from '../lib/async-handler.js';
import { currentUserId } from '../lib/current-user.js';
import { unauthorized } from '../lib/http-error.js';
import * as paymentService from '../services/payment.service.js';
import {
  parseInitiatePayment,
  parsePaymentQuery,
  parseVerifyStripeSession,
} from '../validation/payment.schemas.js';
import { parseObjectId } from '../validation/schemas.js';

export const initiatePayment = asyncHandler(async (req: Request, res: Response) => {
  if (!req.currentUser) throw unauthorized();
  const { orderId, provider } = parseInitiatePayment(req.body);
  const result = await paymentService.initiatePayment(
    req.currentUser.id,
    req.currentUser.email,
    req.currentUser.name ?? 'Customer',
    orderId,
    provider,
  );

  res.status(201).json({ success: true, data: result });
});

export const stripeWebhook = asyncHandler(async (req: Request, res: Response) => {
  const rawBody = Buffer.isBuffer(req.body)
    ? req.body
    : Buffer.from(JSON.stringify(req.body ?? {}));
  const signature = req.header('stripe-signature');
  const result = await paymentService.handleStripeWebhook(rawBody, signature);

  res.status(200).json({ success: true, data: result });
});

export const verifyStripeSession = asyncHandler(async (req: Request, res: Response) => {
  const { sessionId } = parseVerifyStripeSession(req.body);
  const payment = await paymentService.verifyStripeSession(currentUserId(req), sessionId);

  res.status(200).json({ success: true, data: { payment } });
});

export const sslcommerzCallback = asyncHandler(async (req: Request, res: Response) => {
  const outcome = typeof req.query.outcome === 'string' ? req.query.outcome : 'ipn';
  // SSLCommerz IPN delivers form fields in the POST body, while the browser
  // success/fail/cancel redirects send tran_id/val_id in the query string.
  const payload = {
    ...(req.query as Record<string, unknown>),
    ...(req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {}),
  };
  const result = await paymentService.handleSslcommerzCallback(outcome, payload);

  if (outcome !== 'ipn' && result.redirectUrl) {
    res.redirect(303, result.redirectUrl);
    return;
  }

  res.status(200).json({ success: true, data: result });
});

export const listMyPayments = asyncHandler(async (req: Request, res: Response) => {
  const query = parsePaymentQuery(req.query);
  const result = await paymentService.listMyPayments(currentUserId(req), query);

  res.status(200).json({ success: true, data: result });
});

export const listSellerPayments = asyncHandler(async (req: Request, res: Response) => {
  const query = parsePaymentQuery(req.query);
  const result = await paymentService.listSellerPayments(currentUserId(req), query);

  res.status(200).json({ success: true, data: result });
});

export const listOrderPayments = asyncHandler(async (req: Request, res: Response) => {
  if (!req.currentUser) throw unauthorized();
  const payments = await paymentService.listOrderPayments(
    parseObjectId(req.params.orderId),
    req.currentUser.id,
    req.currentUser.role,
  );

  res.status(200).json({ success: true, data: { items: payments } });
});

export const getReceipt = asyncHandler(async (req: Request, res: Response) => {
  if (!req.currentUser) throw unauthorized();
  const receipt = await paymentService.getPaymentReceipt(
    parseObjectId(req.params.id),
    req.currentUser.id,
    req.currentUser.role,
  );

  res.status(200).json({ success: true, data: { receipt } });
});
