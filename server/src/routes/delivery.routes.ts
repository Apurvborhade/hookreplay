import { Router } from 'express';
import type { AppConfig } from '../config/appConfig.js';
import * as deliveries from '../controllers/delivery.controller.js';
import { createRequireAuth } from '../middleware/requireAuth.js';
import { validateParams } from '../middleware/validate.js';
import { idParamsSchema } from '../schemas/common.schemas.js';

export function createDeliveryRouter(config: AppConfig): Router {
  const router = Router();
  router.use(createRequireAuth(config.jwtSecret));
  router.get('/:id', validateParams(idParamsSchema), deliveries.get);
  return router;
}
