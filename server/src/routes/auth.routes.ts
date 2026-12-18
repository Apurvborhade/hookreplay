import { Router } from 'express';
import type { AppConfig } from '../config/appConfig.js';
import { createAuthController } from '../controllers/auth.controller.js';
import { createLoginLimiter, createRegisterLimiter } from '../middleware/rateLimits.js';
import { createRequireAuth } from '../middleware/requireAuth.js';
import { validateBody } from '../middleware/validate.js';
import { loginSchema, registerSchema } from '../schemas/auth.schemas.js';

export function createAuthRouter(config: AppConfig): Router {
  const router = Router();
  const auth = createAuthController(config);

  // Validation first, so a mistyped form does not use up one of the few sign-up attempts.
  router.post('/register', validateBody(registerSchema), createRegisterLimiter(), auth.register);
  router.post('/login', createLoginLimiter(), validateBody(loginSchema), auth.login);
  router.post('/logout', auth.logout);
  router.get('/me', createRequireAuth(config.jwtSecret), auth.me);

  return router;
}
