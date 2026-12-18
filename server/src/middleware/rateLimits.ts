import { rateLimit } from 'express-rate-limit';
import { CAPTURE_RATE_LIMIT, LOGIN_RATE_LIMIT, REGISTER_RATE_LIMIT } from '../config/constants.js';
import { AppError } from '../utils/AppError.js';

type LimitSettings = { windowMs: number; limit: number; skipSuccessfulRequests?: boolean };

function createLimiter({ windowMs, limit, skipSuccessfulRequests = false }: LimitSettings) {
  return rateLimit({
    windowMs,
    limit,
    skipSuccessfulRequests,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: (_req, _res, next) => {
      next(new AppError(429, 'RATE_LIMITED', 'Too many attempts. Try again later.'));
    },
  });
}

// Only failed logins (any status >= 400) count, so the limit slows password guessing
// without locking out someone who logs in often.
export const createLoginLimiter = () =>
  createLimiter({ ...LOGIN_RATE_LIMIT, skipSuccessfulRequests: true });
export const createRegisterLimiter = () => createLimiter(REGISTER_RATE_LIMIT);
export const createCaptureLimiter = () => createLimiter(CAPTURE_RATE_LIMIT);
