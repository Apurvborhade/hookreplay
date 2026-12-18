import express, { type Express } from 'express';
import helmet from 'helmet';
import { API_JSON_LIMIT } from './config/constants.js';
import healthRoutes from './routes/health.routes.js';
import { notFound } from './middleware/notFound.js';
import { errorHandler } from './middleware/errorHandler.js';

export function createApp(): Express {
  const app = express();

  app.use(helmet());

  // The /hooks capture route (step 4) goes here, before any body parser, to keep raw bytes.

  app.use('/api', express.json({ limit: API_JSON_LIMIT }));
  app.use('/api/health', healthRoutes);

  app.use(notFound);
  app.use(errorHandler);

  return app;
}
