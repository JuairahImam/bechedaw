import mongoose, { type ClientSession } from 'mongoose';

import { env } from '../config/env.js';

export type OptionalSession = ClientSession | undefined;

/** Standalone development MongoDB has no replica set and cannot transact. */
export const isTransactional = (): boolean =>
  env.nodeEnv === 'production' || env.nodeEnv === 'staging';

/**
 * Runs work in a MongoDB transaction when the topology supports it. On a
 * standalone development server the work runs without a session instead.
 */
export const withTransaction = async <T>(work: (session: OptionalSession) => Promise<T>): Promise<T> => {
  if (!isTransactional()) {
    return work(undefined);
  }

  const session = await mongoose.startSession();
  try {
    let result!: T;
    await session.withTransaction(async () => {
      result = await work(session);
    });
    return result;
  } finally {
    await session.endSession();
  }
};
