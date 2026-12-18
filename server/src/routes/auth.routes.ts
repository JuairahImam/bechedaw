import { toNodeHandler } from 'better-auth/node';
import { Router, type Application } from 'express';

import { getMe } from '../controllers/auth.controller.js';
import type { Auth } from '../lib/auth.js';
import { authenticate } from '../middlewares/authenticate.js';

/**
 * Mounts Better Auth's native endpoints (sign-up, sign-in, session, token,
 * jwks, sign-out, /ok). Express 4 requires the `*` catch-all syntax, and the
 * handler must run before express.json().
 */
export const mountAuthHandler = (app: Application, auth: Auth): void => {
  app.all('/api/auth/*', toNodeHandler(auth));
};

export const createProtectedAuthRouter = (): Router => {
  const router = Router();

  router.get('/me', authenticate, getMe);

  return router;
};
