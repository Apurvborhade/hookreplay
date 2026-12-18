import type { RequestHandler } from 'express';
import { AppError } from '../utils/AppError.js';

/** Runs after every route: nothing matched, so the route does not exist. */
export const notFound: RequestHandler = (_req, _res, next) => {
  next(new AppError(404, 'NOT_FOUND', 'Route not found'));
};
