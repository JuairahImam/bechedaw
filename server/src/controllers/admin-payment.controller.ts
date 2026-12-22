import type { Request, Response } from 'express';

import { asyncHandler } from '../lib/async-handler.js';
import { currentUserId } from '../lib/current-user.js';
import * as paymentService from '../services/payment.service.js';
import { parseAdminPaymentQuery, parseRefundPayment } from '../validation/payment.schemas.js';
import { parseObjectId } from '../validation/schemas.js';

export const listTransactions = asyncHandler(async (req: Request, res: Response) => {
  const query = parseAdminPaymentQuery(req.query);
  const result = await paymentService.listAdminTransactions(query);

  res.status(200).json({ success: true, data: result });
});

export const getTransaction = asyncHandler(async (req: Request, res: Response) => {
  const transaction = await paymentService.getAdminTransaction(parseObjectId(req.params.id));

  res.status(200).json({ success: true, data: { transaction } });
});

export const refundTransaction = asyncHandler(async (req: Request, res: Response) => {
  const { note } = parseRefundPayment(req.body);
  const transaction = await paymentService.refundTransaction(
    parseObjectId(req.params.id),
    currentUserId(req),
    note,
  );

  res.status(200).json({ success: true, data: { transaction } });
});
