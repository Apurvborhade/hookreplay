import { loadEnv, type Env } from './config/env.js';
import { appConfigFromEnv } from './config/appConfig.js';
import { connectDb, disconnectDb } from './config/db.js';
import { SHUTDOWN_GRACE_MS } from './config/constants.js';
import { User } from './models/user.model.js';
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

try {
  await connectDb(env.MONGODB_URI);
  // The unique email index must exist before the first sign-up, or duplicates could slip in.
  await User.init();
  logger.info('Connected to MongoDB');
} catch (err) {
  // Keep serving so /api/health can report it. Mongoose does not retry a failed first connect.
  logger.error(
    { errMessage: err instanceof Error ? err.message : String(err) },
    'Could not connect to MongoDB. Check MONGODB_URI and Atlas Network Access, then restart.',
  );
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
