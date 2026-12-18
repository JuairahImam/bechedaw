import type { NextFunction, Request, Response } from 'express';

import { verifyAccessToken } from '../lib/jwt.js';
import { toAuthenticatedUser } from '../services/auth.service.js';

const BEARER_PATTERN = /^Bearer\s+(.+)$/i;

const unauthorized = (res: Response, message: string): void => {
  res.status(401).json({ success: false, error: { message } });
};

/**
 * Verifies a Bearer JWT against Better Auth's JWKS before allowing the request
 * through. The Authorization header is never logged.
 */
export const authenticate = async (
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  const header = req.header('authorization');
  const match = header ? BEARER_PATTERN.exec(header) : null;

  if (!match) {
    unauthorized(res, 'Authentication required');
    return;
  }

  try {
    const payload = await verifyAccessToken(match[1]);
    const user = toAuthenticatedUser(payload);

    if (!user) {
      unauthorized(res, 'Invalid token payload');
      return;
    }

    req.authUser = user;
    next();
  } catch {
    unauthorized(res, 'Invalid or expired token');
  }
};
