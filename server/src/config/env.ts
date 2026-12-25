import 'dotenv/config';

const parseOrigins = (value: string): string[] =>
  value
    .split(',')
    .map((origin) => origin.trim())
    .filter((origin) => origin.length > 0);

const parseAdminInvitations = (value: string): Record<string, string> => {
  if (!value) return {};
  const parsed: unknown = JSON.parse(value);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('ADMIN_ENROLLMENT_INVITATIONS must be an object.');
  }
  const invitations: Record<string, string> = {};
  for (const [email, hash] of Object.entries(parsed)) {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || typeof hash !== 'string' || !/^[a-f0-9]{64}$/i.test(hash)) {
      throw new Error('Invalid administrator invitation configuration.');
    }
    invitations[email.toLowerCase()] = hash;
  }
  return invitations;
};

const nodeEnv = process.env.NODE_ENV ?? 'development';

/**
 * Centralized, typed access to runtime configuration.
 * All environment reads for the server live here. No secret values are logged.
 */
export const env = {
  nodeEnv,
  port: process.env.PORT ?? '4000',
  appName: process.env.APP_NAME ?? 'Bechedaw API',
  mongodbUri: process.env.MONGODB_URI ?? '',
  mongodbDbName: process.env.MONGODB_DB_NAME ?? '',
  betterAuthSecret: process.env.BETTER_AUTH_SECRET ?? '',
  betterAuthUrl: process.env.BETTER_AUTH_URL ?? '',
  clientUrl: process.env.CLIENT_URL ?? 'http://localhost:3000',
  trustedOrigins: parseOrigins(
    process.env.TRUSTED_ORIGINS ?? process.env.CLIENT_URL ?? 'http://localhost:3000',
  ),
  adminEnrollmentEmail: (process.env.ADMIN_ENROLLMENT_EMAIL ?? '').trim().toLowerCase(),
  adminEnrollmentTokenHash: process.env.ADMIN_ENROLLMENT_TOKEN_HASH ?? '',
  adminEnrollmentInvitations: parseAdminInvitations(process.env.ADMIN_ENROLLMENT_INVITATIONS ?? ''),
  stripeSecretKey: process.env.STRIPE_SECRET_KEY ?? '',
  stripeWebhookSecret: process.env.STRIPE_WEBHOOK_SECRET ?? '',
  sslcommerzStoreId: process.env.SSLCOMMERZ_STORE_ID ?? '',
  sslcommerzStorePassword: process.env.SSLCOMMERZ_STORE_PASSWORD ?? '',
  sslcommerzIsLive: process.env.SSLCOMMERZ_IS_LIVE === 'true',
  geminiApiKey: process.env.GEMINI_API_KEY ?? '',
  geminiModel: process.env.GEMINI_MODEL ?? 'gemini-2.5-flash',
  uploadProvider: process.env.UPLOAD_PROVIDER?.trim() || 'auto',
  cloudinaryCloudName: process.env.CLOUDINARY_CLOUD_NAME ?? '',
  cloudinaryApiKey: process.env.CLOUDINARY_API_KEY ?? '',
  cloudinaryApiSecret: process.env.CLOUDINARY_API_SECRET ?? '',
  imgbbApiKey: process.env.IMGBB_API_KEY ?? '',
} as const;

const VALID_NODE_ENVS = new Set(['development', 'test', 'production', 'staging']);
const VALID_UPLOAD_PROVIDERS = new Set(['auto', 'cloudinary', 'imgbb']);
const MONGODB_URI_PATTERN = /^mongodb(?:\+srv)?:\/\/\S+$/;
const DB_NAME_PATTERN = /^[A-Za-z0-9_-]+$/;
const MIN_SECRET_LENGTH = 32;

const isHttpUrl = (value: string): boolean => {
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
};

/** Fail fast at startup when configuration is missing or invalid. */
export function validateEnv(): void {
  if (!VALID_NODE_ENVS.has(env.nodeEnv)) {
    throw new Error(
      `Invalid NODE_ENV: "${env.nodeEnv}". Expected development, test, staging or production.`,
    );
  }

  const missing: string[] = [];
  if (!env.mongodbUri) missing.push('MONGODB_URI');
  if (!env.mongodbDbName) missing.push('MONGODB_DB_NAME');
  if (!env.betterAuthSecret) missing.push('BETTER_AUTH_SECRET');
  if (!env.betterAuthUrl) missing.push('BETTER_AUTH_URL');

  if (missing.length > 0) {
    throw new Error(`Missing required environment variables: ${missing.join(', ')}`);
  }

  const port = Number(env.port);
  if (!Number.isInteger(port) || port <= 0 || port > 65535) {
    throw new Error(`Invalid PORT value: "${env.port}". Expected an integer between 1 and 65535.`);
  }

  if (!MONGODB_URI_PATTERN.test(env.mongodbUri)) {
    throw new Error('MONGODB_URI must be a mongodb:// or mongodb+srv:// connection string.');
  }

  if (!DB_NAME_PATTERN.test(env.mongodbDbName)) {
    throw new Error('MONGODB_DB_NAME contains invalid characters.');
  }

  if (env.betterAuthSecret.length < MIN_SECRET_LENGTH) {
    throw new Error(`BETTER_AUTH_SECRET must be at least ${MIN_SECRET_LENGTH} characters.`);
  }

  if (!isHttpUrl(env.betterAuthUrl)) {
    throw new Error('BETTER_AUTH_URL must be a valid http(s) URL.');
  }

  if (!isHttpUrl(env.clientUrl)) {
    throw new Error('CLIENT_URL must be a valid http(s) URL.');
  }

  if (env.trustedOrigins.length === 0 || env.trustedOrigins.some((origin) => !isHttpUrl(origin))) {
    throw new Error('TRUSTED_ORIGINS must contain at least one valid http(s) URL.');
  }


  if (!VALID_UPLOAD_PROVIDERS.has(env.uploadProvider)) {
    throw new Error('UPLOAD_PROVIDER must be one of: auto, cloudinary, imgbb.');
  }
}
