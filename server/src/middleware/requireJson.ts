import type { Request, RequestHandler } from 'express';
import { AppError } from '../utils/AppError.js';

const BODY_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

function hasBody(req: Request): boolean {
  return (
    req.headers['transfer-encoding'] !== undefined || Number(req.headers['content-length'] ?? 0) > 0
  );
}

// Second CSRF layer: a cross-site HTML form can only send form or text bodies, never JSON.
export const requireJson: RequestHandler = (req, _res, next) => {
  if (!BODY_METHODS.has(req.method) || !hasBody(req) || req.is('application/json')) {
    return next();
  }
  next(new AppError(415, 'UNSUPPORTED_MEDIA_TYPE', 'Request body must be JSON'));
};
