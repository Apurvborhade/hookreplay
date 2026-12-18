import { Router } from 'express';
import type { AppConfig } from '../config/appConfig.js';
import { stream } from '../controllers/stream.controller.js';
import { createRequireAuth } from '../middleware/requireAuth.js';

export function createStreamRouter(config: AppConfig): Router {
  const router = Router();
  router.get('/', createRequireAuth(config.jwtSecret), stream);
  return router;
}
