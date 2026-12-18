import express, { type Express } from 'express';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import type { AppConfig } from './config/appConfig.js';
import { API_JSON_LIMIT } from './config/constants.js';
import { createClientRouter } from './routes/client.routes.js';
import { createCaptureRouter } from './routes/capture.routes.js';
import healthRoutes from './routes/health.routes.js';
import { createAuthRouter } from './routes/auth.routes.js';
import { createDeliveryRouter } from './routes/delivery.routes.js';
import { createEndpointRouter } from './routes/endpoint.routes.js';
import { createEventRouter } from './routes/event.routes.js';
import { createStreamRouter } from './routes/stream.routes.js';
import { requireJson } from './middleware/requireJson.js';
import { notFound } from './middleware/notFound.js';
import { errorHandler } from './middleware/errorHandler.js';

export function createApp(config: AppConfig): Express {
  const app = express();

  // req.ip, and so the rate limits, use the client address this many proxies back.
  app.set('trust proxy', config.trustProxy);

  app.use(helmet());
  app.use(cookieParser());

  // Must stay above the JSON parser, which would consume the raw bytes.
  app.use('/hooks', createCaptureRouter());

  app.use('/api', requireJson, express.json({ limit: API_JSON_LIMIT }));
  app.use('/api/health', healthRoutes);
  app.use('/api/auth', createAuthRouter(config));
  app.use('/api/endpoints', createEndpointRouter(config));
  app.use('/api/events', createEventRouter(config));
  app.use('/api/deliveries', createDeliveryRouter(config));
  app.use('/api/stream', createStreamRouter(config));

  if (config.clientDir) app.use(createClientRouter(config.clientDir));

  app.use(notFound);
  app.use(errorHandler);

  return app;
}
