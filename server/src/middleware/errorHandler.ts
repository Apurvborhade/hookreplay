import type { ErrorRequestHandler, Response } from 'express';
import mongoose from 'mongoose';
import { AppError } from '../utils/AppError.js';
import { isDbUnavailableError } from '../config/db.js';
import { logger } from '../utils/logger.js';
import { pathForLog } from '../utils/logPath.js';

type ErrorReply = [status: number, code: string, message: string];

// Fixed messages, so the parser's own error text never reaches the client.
const BODY_PARSER_ERRORS: Record<string, ErrorReply> = {
  'entity.parse.failed': [400, 'INVALID_JSON', 'Request body is not valid JSON'],
  'entity.too.large': [413, 'PAYLOAD_TOO_LARGE', 'Request body is too large'],
  'charset.unsupported': [415, 'UNSUPPORTED_CHARSET', 'Request body must be UTF-8'],
  'encoding.unsupported': [
    415,
    'UNSUPPORTED_ENCODING',
    'Compressed request bodies are not supported',
  ],
};

function bodyParserReply(err: unknown): ErrorReply | undefined {
  if (typeof err !== 'object' || err === null || !('type' in err)) return undefined;
  return typeof err.type === 'string' ? BODY_PARSER_ERRORS[err.type] : undefined;
}

function sendError(res: Response, [status, code, message]: ErrorReply): void {
  res.status(status).json({ error: { code, message } });
}

export const errorHandler: ErrorRequestHandler = (err: unknown, req, res, next) => {
  if (res.headersSent) return next(err);

  if (err instanceof AppError) {
    return sendError(res, [err.status, err.code, err.message]);
  }

  // Express's router throws URIError when a path parameter cannot be decoded (e.g. %zz).
  if (err instanceof URIError) {
    return sendError(res, [400, 'BAD_REQUEST', 'Malformed URL']);
  }

  // Backstop for an id that skipped route validation: still the client's fault, not a 500.
  if (err instanceof mongoose.Error.CastError) {
    return sendError(res, [400, 'INVALID_ID', 'Invalid id']);
  }

  const parserReply = bodyParserReply(err);
  if (parserReply) {
    return sendError(res, parserReply);
  }

  if (isDbUnavailableError(err)) {
    logger.warn({ method: req.method, path: pathForLog(req.path) }, 'Database unavailable');
    return sendError(res, [503, 'DB_UNAVAILABLE', 'Service temporarily unavailable']);
  }

  logger.error({ err, method: req.method, path: pathForLog(req.path) }, 'Unhandled error');
  return sendError(res, [500, 'INTERNAL_ERROR', 'Something went wrong']);
};
