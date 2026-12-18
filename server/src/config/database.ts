import mongoose, { type Connection, type Mongoose } from 'mongoose';

import { env } from './env.js';

export type DatabaseState = 'connected' | 'disconnected';

let connectionPromise: Promise<Mongoose> | null = null;
let hasConnected = false;

const connection: Connection = mongoose.connection;

/**
 * Removes connection strings / credentials from any text before it is logged.
 * Mongoose driver errors can embed the URI, so this is applied to every message.
 */
export const formatDatabaseError = (error: unknown): string => {
  const raw = error instanceof Error ? error.message : String(error);

  return raw
    .replace(/mongodb(?:\+srv)?:\/\/[^\s'")\]]+/gi, '[redacted-connection-string]')
    .replace(/\/\/[^@\s]+@/g, '//[redacted]@');
};

connection.on('connected', () => {
  hasConnected = true;
  console.log('[database] Connection established');
});

connection.on('reconnected', () => {
  hasConnected = true;
  console.log('[database] Connection re-established');
});

connection.on('disconnected', () => {
  if (hasConnected) {
    console.warn('[database] Connection lost; driver will attempt to reconnect');
  }
});

connection.on('error', (error: Error) => {
  console.error('[database] Connection error:', formatDatabaseError(error));
});

/**
 * Opens the single shared Mongoose connection. Concurrent callers receive the
 * same promise, and a failed attempt is cleared so a later retry can succeed.
 */
export const connectDatabase = async (): Promise<Mongoose> => {
  if (connectionPromise) {
    return connectionPromise;
  }

  connectionPromise = mongoose
    .connect(env.mongodbUri, {
      dbName: env.mongodbDbName,
      maxPoolSize: 10,
      minPoolSize: 1,
      serverSelectionTimeoutMS: 10_000,
      socketTimeoutMS: 45_000,
      retryWrites: true,
      retryReads: true,
    })
    .catch((error: unknown) => {
      connectionPromise = null;
      throw error;
    });

  return connectionPromise;
};

/** Closes the connection cleanly and allows a fresh connection afterwards. */
export const disconnectDatabase = async (): Promise<void> => {
  if (!connectionPromise && mongoose.connection.readyState === 0) {
    return;
  }

  hasConnected = false;
  await mongoose.disconnect();
  connectionPromise = null;
};

/** Readiness uses the real driver state, never cached configuration values. */
export const getDatabaseState = (): DatabaseState =>
  mongoose.connection.readyState === 1 ? 'connected' : 'disconnected';

/**
 * A live round-trip is the only trustworthy readiness signal: readyState can
 * remain "connected" for a while after a server dies. Never throws and never
 * exposes driver errors or connection details to callers.
 */
export const checkDatabaseReachability = async (timeoutMs = 2_000): Promise<boolean> => {
  if (mongoose.connection.readyState !== 1 || !mongoose.connection.db) {
    return false;
  }

  let timer: ReturnType<typeof setTimeout> | undefined;

  const timeout = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => reject(new Error('Database ping timed out')), timeoutMs);
  });

  try {
    await Promise.race([mongoose.connection.db.admin().ping(), timeout]);
    return true;
  } catch {
    return false;
  } finally {
    if (timer) clearTimeout(timer);
  }
};
