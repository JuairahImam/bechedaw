import type { Request, Response } from 'express';

import { asyncHandler } from '../lib/async-handler.js';
import { currentUserId } from '../lib/current-user.js';
import { unauthorized } from '../lib/http-error.js';
import * as orderService from '../services/order.service.js';
import {
  parseCreateOrder,
  parseOrderNote,
  parseOrderQuery,
  parseUpdateOrderStatus,
} from '../validation/order.schemas.js';
import { parseObjectId } from '../validation/schemas.js';

export const createOrder = asyncHandler(async (req: Request, res: Response) => {
  const input = parseCreateOrder(req.body);
  const order = await orderService.createOrder(currentUserId(req), input);

  res.status(201).json({ success: true, data: { order } });
});

export const listMyOrders = asyncHandler(async (req: Request, res: Response) => {
  const query = parseOrderQuery(req.query);
  const result = await orderService.listMyOrders(currentUserId(req), query);

  res.status(200).json({ success: true, data: result });
});

export const listSellerOrders = asyncHandler(async (req: Request, res: Response) => {
  const query = parseOrderQuery(req.query);
  const result = await orderService.listSellerOrders(currentUserId(req), query);

  res.status(200).json({ success: true, data: result });
});

export const getOrder = asyncHandler(async (req: Request, res: Response) => {
  if (!req.currentUser) throw unauthorized();
  const order = await orderService.getOrderById(
    parseObjectId(req.params.id),
    req.currentUser.id,
    req.currentUser.role,
  );

  res.status(200).json({ success: true, data: { order } });
});

export const cancelOrder = asyncHandler(async (req: Request, res: Response) => {
  if (!req.currentUser) throw unauthorized();
  const { note } = parseOrderNote(req.body);
  const order = await orderService.transitionOrderStatus(
    parseObjectId(req.params.id),
    req.currentUser.id,
    req.currentUser.role,
    'CANCELLED',
    note,
  );

  res.status(200).json({ success: true, data: { order } });
});

export const shipOrder = asyncHandler(async (req: Request, res: Response) => {
  if (!req.currentUser) throw unauthorized();
  const { note } = parseOrderNote(req.body);
  const order = await orderService.transitionOrderStatus(
    parseObjectId(req.params.id),
    req.currentUser.id,
    req.currentUser.role,
    'SHIPPED',
    note,
  );

  res.status(200).json({ success: true, data: { order } });
});

export const deliverOrder = asyncHandler(async (req: Request, res: Response) => {
  if (!req.currentUser) throw unauthorized();
  const { note } = parseOrderNote(req.body);
  const order = await orderService.transitionOrderStatus(
    parseObjectId(req.params.id),
    req.currentUser.id,
    req.currentUser.role,
    'DELIVERED',
    note,
  );

  res.status(200).json({ success: true, data: { order } });
});

export const updateOrderStatus = asyncHandler(async (req: Request, res: Response) => {
  if (!req.currentUser) throw unauthorized();
  const { status, note } = parseUpdateOrderStatus(req.body);
  const order = await orderService.transitionOrderStatus(
    parseObjectId(req.params.id),
    req.currentUser.id,
    req.currentUser.role,
    status,
    note,
  );

  res.status(200).json({ success: true, data: { order } });
});
