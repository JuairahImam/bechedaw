import 'dotenv/config';

/**
 * Centralized, typed access to runtime configuration.
 * All environment reads for the server live here. No secret values are logged.
 */
export const env = {
  nodeEnv: process.env.NODE_ENV ?? 'development',
  port: process.env.PORT ?? '4000',
  appName: process.env.APP_NAME ?? 'Bechedaw API',
  mongodbUri: process.env.MONGODB_URI ?? '',
  mongodbDbName: process.env.MONGODB_DB_NAME ?? '',
} as const;

const VALID_NODE_ENVS = new Set(['development', 'test', 'production', 'staging']);
const MONGODB_URI_PATTERN = /^mongodb(?:\+srv)?:\/\/\S+$/;
const DB_NAME_PATTERN = /^[A-Za-z0-9_-]+$/;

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
}
