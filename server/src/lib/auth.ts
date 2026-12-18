import { mongodbAdapter } from '@better-auth/mongo-adapter';
import { betterAuth } from 'better-auth';
import { jwt } from 'better-auth/plugins';
import mongoose from 'mongoose';

import { env } from '../config/env.js';
import { UserModel } from '../models/user.model.js';
import { ROLES, SELLER_STATUSES } from '../types/domain.js';

/**
 * Builds the auth instance lazily, after the shared Mongoose connection is
 * ready. The adapter reuses that native MongoClient instead of opening a
 * second, unmanaged connection pool.
 *
 * Authorization fields are server-owned: `input: false` prevents sign-up and
 * profile payloads from setting them. Only the bootstrap e-mail hook below may
 * create an ADMIN.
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
    user: {
      additionalFields: {
        role: {
          type: [...ROLES],
          required: false,
          defaultValue: 'USER',
          input: false,
          returned: true,
        },
        sellerStatus: {
          type: [...SELLER_STATUSES],
          required: false,
          defaultValue: 'NOT_APPLIED',
          input: false,
          returned: true,
        },
        isBanned: {
          type: 'boolean',
          required: false,
          defaultValue: false,
          input: false,
          returned: true,
        },
        isVerified: {
          type: 'boolean',
          required: false,
          defaultValue: false,
          input: false,
          returned: true,
        },
      },
    },
    databaseHooks: {
      user: {
        create: {
          after: async (user) => {
            if (env.bootstrapAdminEmails.includes(user.email.toLowerCase())) {
              await UserModel.updateOne({ _id: user.id }, { $set: { role: 'ADMIN' } });
            }
          },
        },
      },
    },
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
    plugins: [
      jwt({
        // Keep authorization claims out of the token; middleware reads them
        // from the database on every request.
        jwt: {
          definePayload: ({ user }) => ({
            id: user.id,
            email: user.email,
            name: user.name,
          }),
        },
      }),
    ],
  });
};

export type Auth = ReturnType<typeof createAuth>;
