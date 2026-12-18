import type { CookieOptions, Request, Response } from 'express';
import type { AppConfig } from '../config/appConfig.js';
import { SESSION_COOKIE_NAME, SESSION_TTL_SECONDS } from '../config/constants.js';
import type { Credentials } from '../schemas/auth.schemas.js';
import * as authService from '../services/auth.service.js';
import { createSessionToken } from '../services/session.service.js';
import { unauthenticated } from '../middleware/requireAuth.js';

export function createAuthController(config: AppConfig) {
  const cookieOptions: CookieOptions = {
    httpOnly: true,
    sameSite: 'lax',
    secure: config.secureCookies,
    path: '/',
  };

  function startSession(res: Response, user: authService.PublicUser): void {
    res.cookie(SESSION_COOKIE_NAME, createSessionToken(user.id, config.jwtSecret), {
      ...cookieOptions,
      maxAge: SESSION_TTL_SECONDS * 1000,
    });
  }

  return {
    async register(req: Request, res: Response): Promise<void> {
      const { email, password } = req.body as Credentials;
      const user = await authService.register(email, password);
      startSession(res, user);
      res.status(201).json({ user });
    },

    async login(req: Request, res: Response): Promise<void> {
      const { email, password } = req.body as Credentials;
      const user = await authService.login(email, password);
      startSession(res, user);
      res.json({ user });
    },

    logout(_req: Request, res: Response): void {
      res.clearCookie(SESSION_COOKIE_NAME, cookieOptions);
      res.status(204).end();
    },

    async me(req: Request, res: Response): Promise<void> {
      const user = req.userId ? await authService.getUserById(req.userId) : null;
      if (!user) throw unauthenticated();
      res.json({ user });
    },
  };
}
