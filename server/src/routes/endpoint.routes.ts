import { Router } from 'express';
import type { AppConfig } from '../config/appConfig.js';
import { createEndpointController } from '../controllers/endpoint.controller.js';
import { listForEndpoint } from '../controllers/event.controller.js';
import { createRequireAuth } from '../middleware/requireAuth.js';
import { validateBody, validateParams } from '../middleware/validate.js';
import { idParamsSchema } from '../schemas/common.schemas.js';
import { createEndpointSchema, updateEndpointSchema } from '../schemas/endpoint.schemas.js';

export function createEndpointRouter(config: AppConfig): Router {
  const router = Router();
  const endpoints = createEndpointController(config);
  const validId = validateParams(idParamsSchema);

  // Login is checked before anything else, so every route returns 401 when logged out.
  router.use(createRequireAuth(config.jwtSecret));

  router.get('/', endpoints.list);
  router.post('/', validateBody(createEndpointSchema), endpoints.create);
  router.get('/:id', validId, endpoints.get);
  router.patch('/:id', validId, validateBody(updateEndpointSchema), endpoints.update);
  router.delete('/:id', validId, endpoints.remove);
  router.get('/:id/events', validId, listForEndpoint);

  return router;
}
