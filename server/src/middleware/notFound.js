import { AppError } from '../utils/AppError.js';

/** Runs after every route: nothing matched, so the route does not exist. */
export function notFound(_req, _res, next) {
  next(new AppError(404, 'NOT_FOUND', 'Route not found'));
}
