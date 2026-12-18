import type { ErrorRequestHandler, Response } from 'express';
import { AppError } from '../utils/AppError.js';
import { isDbUnavailableError } from '../config/db.js';
import { logger } from '../utils/logger.js';

type ErrorReply = [status: number, code: string, message: string];

// Errors raised by express.json() carry a `type`. These are the client's fault,
// so they get a 4xx with a fixed message rather than the parser's own text.
const BODY_PARSER_ERRORS: Record<string, ErrorReply> = {
  'entity.parse.failed': [400, 'INVALID_JSON', 'Request body is not valid JSON'],
  'entity.too.large': [413, 'PAYLOAD_TOO_LARGE', 'Request body is too large'],
  'encoding.unsupported': [415, 'UNSUPPORTED_ENCODING', 'Compressed request bodies are not supported'],
};

function bodyParserReply(err: unknown): ErrorReply | undefined {
  if (typeof err !== 'object' || err === null || !('type' in err)) return undefined;
  return typeof err.type === 'string' ? BODY_PARSER_ERRORS[err.type] : undefined;
}

function sendError(res: Response, [status, code, message]: ErrorReply): void {
  res.status(status).json({ error: { code, message } });
}

/**
 * The one place errors become responses. Express 5 sends rejected async
 * handlers here too. Unexpected errors are logged and never shown to the client.
 * `err` is `unknown`: anything can be thrown, so it is checked before use.
 */
export const errorHandler: ErrorRequestHandler = (err: unknown, req, res, next) => {
  // If the response has started, Express must close the connection itself.
  if (res.headersSent) return next(err);

  if (err instanceof AppError) {
    return sendError(res, [err.status, err.code, err.message]);
  }

  const parserReply = bodyParserReply(err);
  if (parserReply) {
    return sendError(res, parserReply);
  }

  if (isDbUnavailableError(err)) {
    logger.warn({ method: req.method, path: req.path }, 'Database unavailable');
    return sendError(res, [503, 'DB_UNAVAILABLE', 'Service temporarily unavailable']);
  }

  logger.error({ err, method: req.method, path: req.path }, 'Unhandled error');
  return sendError(res, [500, 'INTERNAL_ERROR', 'Something went wrong']);
};
