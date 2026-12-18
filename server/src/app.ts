import cors from 'cors';
import express, { type Application } from 'express';

import { env } from './config/env.js';
import type { Auth } from './lib/auth.js';
import { errorHandler } from './middlewares/error.middleware.js';
import { notFoundHandler } from './middlewares/not-found.middleware.js';
import { mountAuthHandler } from './routes/auth.routes.js';
import { createApiRouter } from './routes/index.js';

/** Builds a fresh Express app, keeping the listen() concern in server.ts. */
export const createApp = (auth: Auth): Application => {
  const app = express();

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

  app.use(express.json());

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
