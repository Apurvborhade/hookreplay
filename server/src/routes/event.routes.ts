import { Router } from 'express';
import type { AppConfig } from '../config/appConfig.js';
import * as deliveries from '../controllers/delivery.controller.js';
import * as events from '../controllers/event.controller.js';
import { createReplayLimiter } from '../middleware/rateLimits.js';
import { createRequireAuth } from '../middleware/requireAuth.js';
import { validateBody, validateParams } from '../middleware/validate.js';
import { idParamsSchema } from '../schemas/common.schemas.js';
import { replaySchema } from '../schemas/delivery.schemas.js';

export function createEventRouter(config: AppConfig): Router {
  const router = Router();
  const validId = validateParams(idParamsSchema);
  router.use(createRequireAuth(config.jwtSecret));
  router.get('/:id', validId, events.get);
  router.get('/:id/deliveries', validId, deliveries.listForEvent);
  router.post(
    '/:id/replay',
    validId,
    createReplayLimiter(),
    validateBody(replaySchema),
    deliveries.replay,
  );
  return router;
}
