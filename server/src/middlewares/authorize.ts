import type { NextFunction, Request, Response } from 'express';

import { extractBearerToken, verifyAccessToken } from '../lib/jwt.js';
import { getUserById } from '../services/user.service.js';
import { UserModel } from '../models/user.model.js';
import { toAuthenticatedUser } from '../services/auth.service.js';
import type { Role } from '../types/domain.js';

const deny = (res: Response, status: number, code: string, message: string): void => {
  res.status(status).json({ success: false, error: { message, code } });
};

/**
 * Verifies the Bearer JWT, then loads fresh authorization state from MongoDB.
 * Role and sellerStatus from the token are deliberately ignored.
 */
export const authenticateJWT = async (
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  const token = extractBearerToken(req.header('authorization'));

  if (!token) {
    deny(res, 401, 'UNAUTHORIZED', 'Authentication required');
    return;
  }

  try {
    const payload = await verifyAccessToken(token);
    const identity = toAuthenticatedUser(payload);

    if (!identity) {
      deny(res, 401, 'INVALID_TOKEN', 'Invalid token payload');
      return;
    }

    const account = await UserModel.findById(identity.id).select('credentialsRevokedAt').lean();
    if (!account || (account.credentialsRevokedAt &&
      (typeof payload.iat !== 'number' || payload.iat <= Math.floor(account.credentialsRevokedAt.getTime() / 1000)))) {
      deny(res, 401, 'TOKEN_REVOKED', 'Please sign in again');
      return;
    }
    req.currentUser = await getUserById(identity.id);
    next();
  } catch {
    deny(res, 401, 'UNAUTHORIZED', 'Invalid or expired token');
  }
};

/** Blocks banned accounts from every protected operation. */
export const rejectBannedUser = (req: Request, res: Response, next: NextFunction): void => {
  if (req.currentUser?.isBanned) {
    deny(res, 403, 'USER_BANNED', 'Account is banned');
    return;
  }
  next();
};

/** Role allow-list. Role is read from the database, not the request or token. */
export const authorize =
  (...roles: Role[]) =>
  (req: Request, res: Response, next: NextFunction): void => {
    if (!req.currentUser || !roles.includes(req.currentUser.role)) {
      deny(res, 403, 'FORBIDDEN', 'Insufficient permissions');
      return;
    }
    next();
  };

/** Seller-only operations require an approved, non-banned SELLER account. */
export const requireApprovedSeller = (req: Request, res: Response, next: NextFunction): void => {
  const user = req.currentUser;

  if (!user || user.role !== 'SELLER' || user.sellerStatus !== 'APPROVED') {
    deny(res, 403, 'SELLER_NOT_APPROVED', 'Approved seller account required');
    return;
  }
  next();
};
