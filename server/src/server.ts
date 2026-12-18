import { createApp } from './app.js';
import { connectDatabase, disconnectDatabase, formatDatabaseError } from './config/database.js';
import { env, validateEnv } from './config/env.js';
import { markShuttingDown } from './config/runtime.js';
import { createAuth } from './lib/auth.js';
import { ensureIndexes } from './lib/ensure-indexes.js';

const SHUTDOWN_TIMEOUT_MS = 10_000;

async function start(): Promise<void> {
  validateEnv();

  // Never accept HTTP traffic until the database connection is established.
  await connectDatabase();
  await ensureIndexes();

  // The auth adapter reuses the now-live Mongoose client.
  const auth = createAuth();
  const app = createApp(auth);

  const server = app.listen(env.port, () => {
    console.log(`[${env.nodeEnv}] ${env.appName} listening on port ${env.port}`);
  });

  let shutdownInProgress = false;

  const shutdown = (signal: string): void => {
    if (shutdownInProgress) {
      return;
    }
    shutdownInProgress = true;
    markShuttingDown();

    console.log(`Received ${signal}; shutting down gracefully...`);

    // Failsafe: a stuck keep-alive connection must not block deployment forever.
    const timeout = setTimeout(() => {
      console.error('Shutdown timed out; forcing exit.');
      process.exit(1);
    }, SHUTDOWN_TIMEOUT_MS);
    timeout.unref();

    // Stops accepting new connections; in-flight requests may still complete.
    server.close(async (closeError) => {
      try {
        await disconnectDatabase();
        clearTimeout(timeout);
        console.log('HTTP server and database connection closed.');
        process.exit(closeError ? 1 : 0);
      } catch (error) {
        clearTimeout(timeout);
        console.error('Error during shutdown:', formatDatabaseError(error));
        process.exit(1);
      }
    });
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

start().catch((error: unknown) => {
  console.error('[Startup failed]', formatDatabaseError(error));
  process.exit(1);
});
