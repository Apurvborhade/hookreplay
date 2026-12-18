import type { RequestHandler } from 'express';
import { SESSION_COOKIE_NAME } from '../config/constants.js';
import { verifySessionToken } from '../services/session.service.js';
import { AppError } from '../utils/AppError.js';

export function unauthenticated(): AppError {
  return new AppError(401, 'UNAUTHENTICATED', 'Not logged in');
}

/** The logged-in user's id, for controllers that run after requireAuth. */
export function currentUserId(req: { userId?: string }): string {
  if (!req.userId) throw unauthenticated();
  return req.userId;
}

export function createRequireAuth(jwtSecret: string): RequestHandler {
  return (req, _res, next) => {
    const token: unknown = req.cookies?.[SESSION_COOKIE_NAME];
    const userId = typeof token === 'string' ? verifySessionToken(token, jwtSecret) : null;
    if (!userId) return next(unauthenticated());
    req.userId = userId;
    next();
  };
}
