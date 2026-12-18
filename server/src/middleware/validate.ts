import type { RequestHandler } from 'express';
import type { ZodError, ZodType } from 'zod';
import { AppError } from '../utils/AppError.js';

function validationError(error: ZodError): AppError {
  const message = error.issues
    .map((issue) =>
      issue.path.length ? `${issue.path.join('.')}: ${issue.message}` : issue.message,
    )
    .join('; ');
  return new AppError(400, 'VALIDATION_ERROR', message);
}

export function validateBody(schema: ZodType): RequestHandler {
  return (req, _res, next) => {
    const result = schema.safeParse(req.body);
    if (!result.success) return next(validationError(result.error));
    req.body = result.data;
    next();
  };
}

export function validateParams(schema: ZodType): RequestHandler {
  return (req, _res, next) => {
    const result = schema.safeParse(req.params);
    if (!result.success) return next(validationError(result.error));
    next();
  };
}

/**
 * Returns the parsed query. This is a function, not middleware, because Express 5 makes
 * req.query read-only, so middleware could not store the result there.
 */
export function parseQuery<T>(schema: ZodType<T>, query: unknown): T {
  const result = schema.safeParse(query);
  if (!result.success) throw validationError(result.error);
  return result.data;
}
