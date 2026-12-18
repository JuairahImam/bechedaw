import express, { type Application } from 'express';

import { env } from './config/env';
import { errorHandler } from './middlewares/error.middleware';
import { notFoundHandler } from './middlewares/not-found.middleware';
import { createApiRouter } from './routes';

/** Builds a fresh Express app, keeping the listen() concern in server.ts. */
export const createApp = (): Application => {
  const app = express();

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
