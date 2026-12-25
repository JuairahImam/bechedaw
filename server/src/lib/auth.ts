import { mongodbAdapter } from '@better-auth/mongo-adapter';
import { APIError, betterAuth } from 'better-auth';
import { hashPassword, verifyPassword } from 'better-auth/crypto';
import { jwt } from 'better-auth/plugins';
import mongoose from 'mongoose';
import { createHash, timingSafeEqual } from 'node:crypto';

import { env } from '../config/env.js';
import { SellerApplicationModel } from '../models/seller-application.model.js';
import { UserModel } from '../models/user.model.js';
import { ROLES, SELLER_STATUSES } from '../types/domain.js';

const PASSWORD_POLICY_MESSAGE =
  'Password must be at least 6 characters and contain at least one uppercase and one lowercase letter';

/**
 * Better Auth 1.7.30 validates only length; complexity is enforced through the
 * supported `emailAndPassword.password.hash` hook before any user is created.
 */
const assertPasswordPolicy = (password: string): void => {
  if (password.length < 6 || !/[A-Z]/.test(password) || !/[a-z]/.test(password)) {
    throw new APIError('BAD_REQUEST', {
      message: PASSWORD_POLICY_MESSAGE,
      code: 'PASSWORD_POLICY',
    });
  }
};

/**
 * Builds the auth instance lazily, after the shared Mongoose connection is
 * ready. The adapter reuses that native MongoClient instead of opening a
 * second, unmanaged connection pool.
 *
 * Authorization fields are server-owned: `input: false` prevents sign-up and
 * profile payloads from setting them. `intendedRole` is a transient sign-up
 * field consumed by the create hooks and never stored or returned.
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
        // Transient sign-up intent: BUYER -> USER/NOT_APPLIED,
        // SELLER -> SELLER/PENDING (selling still requires admin approval).
        intendedRole: {
          type: ['BUYER', 'SELLER'],
          required: false,
          defaultValue: 'BUYER',
          input: true,
          returned: false,
        },
        adminEnrollmentCode: {
          type: 'string',
          required: false,
          input: true,
          returned: false,
        },
        profileImage: {
          type: 'string',
          required: false,
          defaultValue: null,
          input: false,
          returned: true,
        },
        phone: {
          type: 'string',
          required: false,
          defaultValue: null,
          input: false,
          returned: true,
        },
        address: {
          type: 'string',
          required: false,
          defaultValue: null,
          input: false,
          returned: true,
        },
        businessName: {
          type: 'string',
          required: false,
          defaultValue: null,
          input: false,
          returned: true,
        },
        businessDescription: {
          type: 'string',
          required: false,
          defaultValue: null,
          input: false,
          returned: true,
        },
      },
    },
    databaseHooks: {
      user: {
        create: {
          before: async (data) => {
            const { adminEnrollmentCode, ...userData } = data;
            const email = typeof data.email === 'string' ? data.email.toLowerCase() : '';
            const invitationHash = env.adminEnrollmentInvitations[email] ??
              (email && email === env.adminEnrollmentEmail ? env.adminEnrollmentTokenHash : undefined);
            const isEnrollment = invitationHash !== undefined;
            if (isEnrollment) {
              const expected = invitationHash;
              const actual = createHash('sha256').update(
                typeof adminEnrollmentCode === 'string' ? adminEnrollmentCode : '',
              ).digest('hex');
              if (typeof adminEnrollmentCode !== 'string' || adminEnrollmentCode.length < 32 ||
                !/^[a-f0-9]{64}$/i.test(expected) ||
                !timingSafeEqual(Buffer.from(expected, 'hex'), Buffer.from(actual, 'hex'))) {
                throw new APIError('FORBIDDEN', { message: 'A valid administrator invitation code is required.' });
              }
            }
            const isBootstrapAdmin = isEnrollment;
            const isSellerSignup = !isBootstrapAdmin && data.intendedRole === 'SELLER';

            return {
              data: {
                ...userData,
                role: isBootstrapAdmin ? 'ADMIN' : isSellerSignup ? 'SELLER' : 'USER',
                sellerStatus: isSellerSignup ? 'PENDING' : 'NOT_APPLIED',
                isBanned: false,
                isVerified: false,
              },
            };
          },
          after: async (user) => {
            // Never persist the transient sign-up intent.
            await UserModel.updateOne({ _id: user.id }, { $unset: { intendedRole: '' } });

            if (user.role === 'ADMIN' || user.email.toLowerCase() === env.adminEnrollmentEmail ||
              Object.hasOwn(env.adminEnrollmentInvitations, user.email.toLowerCase())) return;

            // A seller registration creates a pending application so the
            // existing admin approval workflow handles it end-to-end.
            if (user.intendedRole === 'SELLER') {
              await SellerApplicationModel.create([{ userId: user.id, status: 'PENDING' }]);
            }
          },
        },
      },
    },
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 6,
      maxPasswordLength: 128,
      requireEmailVerification: false,
      revokeSessionsOnPasswordReset: true,
      password: {
        hash: async (password) => {
          assertPasswordPolicy(password);
          return hashPassword(password);
        },
        verify: async ({ hash, password }) => verifyPassword({ hash, password }),
      },
    },
    session: {
      expiresIn: 60 * 60 * 24 * 7,
      updateAge: 60 * 60 * 24,
      // Session reads live user state so approvals, bans and profile updates
      // are reflected immediately instead of staying stale in a signed cookie.
      cookieCache: { enabled: false },
    },
    advanced: {
      // The deployed client and API live on different Vercel subdomains, so
      // production cookies must be SameSite=None; Secure for cross-site use.
      defaultCookieAttributes: {
        httpOnly: true,
        secure: env.nodeEnv === 'production',
        sameSite: env.nodeEnv === 'production' ? 'none' : 'lax',
        path: '/',
        maxAge: 60 * 60 * 24 * 7,
      },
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
