import { loadEnv, type Env } from './config/env.js';
import { connectDb, disconnectDb } from './config/db.js';
import { SHUTDOWN_GRACE_MS } from './config/constants.js';
import { createApp } from './app.js';
import { logger } from './utils/logger.js';

function readEnvOrExit(): Env {
  try {
    return loadEnv();
  } catch (err) {
    // A wrong setting is the developer's to fix: say exactly what, and stop.
    console.error(err instanceof Error ? err.message : err);
    console.error('Copy .env.example to .env and fill it in.');
    process.exit(1);
  }
}

const env = readEnvOrExit();

try {
  await connectDb(env.MONGODB_URI);
  logger.info('Connected to MongoDB');
} catch (err) {
  // Keep serving so /api/health can report the database as down. Mongoose does
  // not retry a failed first connection, so restart once the cause is fixed.
  logger.error(
    { errMessage: err instanceof Error ? err.message : String(err) },
    'Could not connect to MongoDB. Check MONGODB_URI and Atlas Network Access, then restart.',
  );
}

const server = createApp().listen(env.PORT, () => {
  logger.info({ port: env.PORT, nodeEnv: env.NODE_ENV }, 'Server listening');
});

// Stop accepting connections, let open requests finish, then close the database.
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
