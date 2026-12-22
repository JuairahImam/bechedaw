import type { Request, Response } from 'express';

import { asyncHandler } from '../lib/async-handler.js';
import { currentUserId } from '../lib/current-user.js';
import * as adminService from '../services/admin.service.js';
import * as sellerService from '../services/seller.service.js';
import { ROLES, SELLER_STATUSES, type Role, type SellerStatus } from '../types/domain.js';
import {
  banSchema,
  decisionSchema,
  parseObjectId,
  parseOrThrow,
  parseUserId,
} from '../validation/schemas.js';

export const listApplications = asyncHandler(async (req: Request, res: Response) => {
  const rawStatus = typeof req.query.status === 'string' ? req.query.status.toUpperCase() : undefined;
  const status =
    rawStatus && (SELLER_STATUSES as readonly string[]).includes(rawStatus)
      ? (rawStatus as SellerStatus)
      : undefined;
  const applications = await sellerService.listApplicationsForAdmin(status);
  res.status(200).json({ success: true, data: { applications } });
});

export const getApplication = asyncHandler(async (req: Request, res: Response) => {
  const application = await sellerService.getApplicationForAdmin(parseObjectId(req.params.id));
  res.status(200).json({ success: true, data: { application } });
});

const decide = (kind: 'approve' | 'reject') =>
  asyncHandler(async (req: Request, res: Response) => {
    const note = parseOrThrow(decisionSchema, req.body ?? {}).note;
    const id = parseObjectId(req.params.id);
    const adminId = currentUserId(req);

    const application =
      kind === 'approve'
        ? await sellerService.approveApplication(id, adminId, note)
        : await sellerService.rejectApplication(id, adminId, note);

    res.status(200).json({ success: true, data: { application } });
  });

export const approveApplication = decide('approve');
export const rejectApplication = decide('reject');

export const suspendSeller = asyncHandler(async (req: Request, res: Response) => {
  const note = parseOrThrow(decisionSchema, req.body ?? {}).note;
  const application = await sellerService.suspendSeller(
    parseObjectId(req.params.id),
    currentUserId(req),
    note,
  );
  res.status(200).json({ success: true, data: { application } });
});

export const restoreSeller = asyncHandler(async (req: Request, res: Response) => {
  const application = await sellerService.restoreSeller(
    parseObjectId(req.params.id),
    currentUserId(req),
  );
  res.status(200).json({ success: true, data: { application } });
});

export const listUsers = asyncHandler(async (req: Request, res: Response) => {
  const search = typeof req.query.search === 'string' ? req.query.search.trim() : undefined;
  const rawRole = typeof req.query.role === 'string' ? req.query.role.toUpperCase() : undefined;
  const role =
    rawRole && (ROLES as readonly string[]).includes(rawRole) ? (rawRole as Role) : undefined;
  const users = await adminService.listManagedUsers({
    ...(search ? { search } : {}),
    ...(role ? { role } : {}),
  });
  res.status(200).json({ success: true, data: { users } });
});

export const getUser = asyncHandler(async (req: Request, res: Response) => {
  const userId = parseUserId(req.params.id);
  const [user, orders] = await Promise.all([
    adminService.getManagedUser(userId),
    adminService.getManagedUserOrders(userId),
  ]);
  res.status(200).json({ success: true, data: { user, orders } });
});

export const getSellerOverview = asyncHandler(async (req: Request, res: Response) => {
  const overview = await adminService.getSellerOverviewForAdmin(parseUserId(req.params.id));
  res.status(200).json({ success: true, data: overview });
});

export const banUser = asyncHandler(async (req: Request, res: Response) => {
  const reason = parseOrThrow(banSchema, req.body ?? {}).reason;
  const user = await adminService.banUser(parseUserId(req.params.id), currentUserId(req), reason);
  res.status(200).json({ success: true, data: { user } });
});

export const unbanUser = asyncHandler(async (req: Request, res: Response) => {
  const user = await adminService.unbanUser(parseUserId(req.params.id), currentUserId(req));
  res.status(200).json({ success: true, data: { user } });
});

export const promoteToSeller = asyncHandler(async (req: Request, res: Response) => {
  const user = await adminService.promoteToSeller(parseUserId(req.params.id), currentUserId(req));
  res.status(200).json({ success: true, data: { user } });
});
