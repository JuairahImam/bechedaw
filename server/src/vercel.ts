import type { Application, Request, Response } from 'express';

import { createApp } from './app.js';
import { connectDatabase, formatDatabaseError } from './config/database.js';
import { validateEnv } from './config/env.js';
import { createAuth } from './lib/auth.js';
import { ensureIndexes } from './lib/ensure-indexes.js';

let cachedAppPromise: Promise<Application> | null = null;

const getApp = async (): Promise<Application> => {
  if (!cachedAppPromise) {
    cachedAppPromise = (async () => {
      validateEnv();
      await connectDatabase();
      await ensureIndexes();
      const auth = createAuth();
      return createApp(auth);
    })().catch((error: unknown) => {
      cachedAppPromise = null;
      console.error('[Vercel cold-start failed]', formatDatabaseError(error));
      throw error;
    });
  }
  return cachedAppPromise;
};

/** Serverless request handler for Vercel Node.js runtime. */
export default async function handler(req: Request, res: Response): Promise<void> {
  const app = await getApp();
  app(req, res);
}
