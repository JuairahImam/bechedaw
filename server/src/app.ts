import cors from 'cors';
import express, { type Application } from 'express';
import type {} from './types/express.js';

import { env } from './config/env.js';
import type { Auth } from './lib/auth.js';
import { errorHandler } from './middlewares/error.middleware.js';
import { notFoundHandler } from './middlewares/not-found.middleware.js';
import { mountAuthHandler } from './routes/auth.routes.js';
import { createApiRouter } from './routes/index.js';

/** Builds a fresh Express app, keeping the listen() concern in server.ts. */
export const createApp = (auth: Auth): Application => {
  const app = express();
  app.set('trust proxy', 1);

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'no-referrer');
    next();
  });

  // Explicit allow-list only — never a wildcard origin together with credentials.
  app.use(
    cors({
      origin: [...env.trustedOrigins],
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization'],
    }),
  );

  // Better Auth consumes the raw request stream: mount before express.json().
  mountAuthHandler(app, auth);

  // Stripe webhook requires the raw JSON buffer for HMAC signature verification.
  app.use('/api/v1/payments/stripe/webhook', express.raw({ type: 'application/json', limit: '1mb' }));

  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: false, limit: '1mb' }));

  app.get('/', (_req, res) => {
    res.json({
      success: true,
      message: `${env.appName} is running`,
      healthCheck: '/health',
    });
  });

  app.use(createApiRouter());

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
};
