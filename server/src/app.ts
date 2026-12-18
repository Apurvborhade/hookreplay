import express, { type Express } from 'express';
import helmet from 'helmet';
import { API_JSON_LIMIT } from './config/constants.js';
import healthRoutes from './routes/health.routes.js';
import { notFound } from './middleware/notFound.js';
import { errorHandler } from './middleware/errorHandler.js';

/**
 * Builds the Express app without starting it, so tests can call it directly
 * through Supertest.
 */
export function createApp(): Express {
  const app = express();

  app.use(helmet());

  // Step 4 mounts the /hooks capture route here, BEFORE any body parser,
  // so webhook bodies are stored as the exact bytes that were sent.

  app.use('/api', express.json({ limit: API_JSON_LIMIT }));
  app.use('/api/health', healthRoutes);

  app.use(notFound);
  app.use(errorHandler);

  return app;
}
