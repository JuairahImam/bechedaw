import type { NextFunction, Request, Response } from 'express';

import { extractBearerToken, verifyAccessToken } from '../lib/jwt.js';
import { toAuthenticatedUser } from '../services/auth.service.js';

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
  const token = extractBearerToken(req.header('authorization'));

  if (!token) {
    unauthorized(res, 'Authentication required');
    return;
  }

  try {
    const payload = await verifyAccessToken(token);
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
