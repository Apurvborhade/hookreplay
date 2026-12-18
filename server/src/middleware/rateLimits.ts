import { rateLimit } from 'express-rate-limit';
import { LOGIN_RATE_LIMIT, REGISTER_RATE_LIMIT } from '../config/constants.js';
import { AppError } from '../utils/AppError.js';

function createLimiter({ windowMs, limit }: { windowMs: number; limit: number }) {
  return rateLimit({
    windowMs,
    limit,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: (_req, _res, next) => {
      next(new AppError(429, 'RATE_LIMITED', 'Too many attempts. Try again later.'));
    },
  });
}

export const createLoginLimiter = () => createLimiter(LOGIN_RATE_LIMIT);
export const createRegisterLimiter = () => createLimiter(REGISTER_RATE_LIMIT);
