import { loadEnv, type Env } from './config/env.js';
import { appConfigFromEnv } from './config/appConfig.js';
import { connectDb, disconnectDb } from './config/db.js';
import { SHUTDOWN_GRACE_MS } from './config/constants.js';
import { ensureIndexes } from './models/index.js';
import { createApp } from './app.js';
import { logger } from './utils/logger.js';

function readEnvOrExit(): Env {
  try {
    return loadEnv();
  } catch (err) {
    console.error(err instanceof Error ? err.message : err);
    console.error('Copy .env.example to .env and fill it in.');
    process.exit(1);
  }
}

const env = readEnvOrExit();

function errMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

let connected = false;
try {
  await connectDb(env.MONGODB_URI);
  connected = true;
  logger.info('Connected to MongoDB');
} catch (err) {
  // Keep serving so /api/health can report it. Mongoose does not retry a failed first connect.
  logger.error(
    { errMessage: errMessage(err) },
    'Could not connect to MongoDB. Check MONGODB_URI and Atlas Network Access, then restart.',
  );
}

if (connected) {
  try {
    await ensureIndexes();
  } catch (err) {
    // Without the unique email index, two sign-ups could create duplicate accounts.
    logger.fatal({ errMessage: errMessage(err) }, 'Could not create database indexes');
    process.exit(1);
  }
}

const server = createApp(appConfigFromEnv(env)).listen(env.PORT, () => {
  logger.info({ port: env.PORT, nodeEnv: env.NODE_ENV }, 'Server listening');
});

function shutdown(signal: NodeJS.Signals): void {
  logger.info({ signal }, 'Shutting down');
  setTimeout(() => process.exit(1), SHUTDOWN_GRACE_MS).unref();
  server.close(async () => {
    await disconnectDb();
    process.exit(0);
  });
}

process.once('SIGTERM', shutdown);
process.once('SIGINT', shutdown);
