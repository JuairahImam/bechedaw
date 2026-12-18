import { mongodbAdapter } from '@better-auth/mongo-adapter';
import { betterAuth } from 'better-auth';
import { jwt } from 'better-auth/plugins';
import mongoose from 'mongoose';

import { env } from '../config/env.js';

/**
 * Builds the auth instance lazily, after the shared Mongoose connection is
 * ready. The adapter reuses that native MongoClient instead of opening a
 * second, unmanaged connection pool.
 */
export const createAuth = () => {
  const client = mongoose.connection.getClient();
  const db = client.db(env.mongodbDbName);
  const transactional = env.nodeEnv === 'production' || env.nodeEnv === 'staging';

  return betterAuth({
    baseURL: env.betterAuthUrl,
    secret: env.betterAuthSecret,
    trustedOrigins: [...env.trustedOrigins],
    database: mongodbAdapter(db, {
      client,
      // Standalone local mongod has no replica set and cannot run transactions.
      transaction: transactional,
    }),
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 8,
      maxPasswordLength: 128,
      requireEmailVerification: false,
    },
    session: {
      expiresIn: 60 * 60 * 24 * 7,
      updateAge: 60 * 60 * 24,
      cookieCache: { enabled: true, maxAge: 5 * 60 },
    },
    defaultCookieAttributes: {
      httpOnly: true,
      secure: env.nodeEnv === 'production',
      sameSite: env.nodeEnv === 'production' ? 'none' : 'lax',
      path: '/',
      maxAge: 60 * 60 * 24 * 7,
    },
    plugins: [jwt()],
  });
};

export type Auth = ReturnType<typeof createAuth>;
