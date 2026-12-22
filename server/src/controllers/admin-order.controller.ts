import type { Request, Response } from 'express';

import { asyncHandler } from '../lib/async-handler.js';
import { currentUserId } from '../lib/current-user.js';
import * as orderService from '../services/order.service.js';
import {
  parseAdminOrderQuery,
  parseOrderNote,
  parseUpdateOrderStatus,
} from '../validation/order.schemas.js';
import { parseObjectId } from '../validation/schemas.js';

export const listOrders = asyncHandler(async (req: Request, res: Response) => {
  const query = parseAdminOrderQuery(req.query);
  const result = await orderService.listAdminOrders(query);

  res.status(200).json({ success: true, data: result });
});

export const getOrder = asyncHandler(async (req: Request, res: Response) => {
  const order = await orderService.getOrderById(
    parseObjectId(req.params.id),
    currentUserId(req),
    'ADMIN',
  );

  res.status(200).json({ success: true, data: { order } });
});

export const updateStatus = asyncHandler(async (req: Request, res: Response) => {
  const { status, note } = parseUpdateOrderStatus(req.body);
  const order = await orderService.transitionOrderStatus(
    parseObjectId(req.params.id),
    currentUserId(req),
    'ADMIN',
    status,
    note,
  );

  res.status(200).json({ success: true, data: { order } });
});

export const refundOrder = asyncHandler(async (req: Request, res: Response) => {
  const { note } = parseOrderNote(req.body);
  const order = await orderService.refundAdminOrder(
    parseObjectId(req.params.id),
    currentUserId(req),
    note,
  );

  res.status(200).json({ success: true, data: { order } });
});
