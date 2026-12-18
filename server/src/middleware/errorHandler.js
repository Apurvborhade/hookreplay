import { AppError } from '../utils/AppError.js';
import { isDbUnavailableError } from '../config/db.js';
import { logger } from '../utils/logger.js';

// Errors raised by express.json() carry a `type`. These are the client's fault,
// so they get a 4xx with a fixed message rather than the parser's own text.
const BODY_PARSER_ERRORS = {
  'entity.parse.failed': [400, 'INVALID_JSON', 'Request body is not valid JSON'],
  'entity.too.large': [413, 'PAYLOAD_TOO_LARGE', 'Request body is too large'],
  'encoding.unsupported': [415, 'UNSUPPORTED_ENCODING', 'Compressed request bodies are not supported'],
};

function sendError(res, status, code, message) {
  res.status(status).json({ error: { code, message } });
}

/**
 * The one place errors become responses. Express 5 sends rejected async
 * handlers here too. Unexpected errors are logged and never shown to the client.
 */
export function errorHandler(err, req, res, next) {
  // If the response has started, Express must close the connection itself.
  if (res.headersSent) return next(err);

  if (err instanceof AppError) {
    return sendError(res, err.status, err.code, err.message);
  }

  const bodyParserError = BODY_PARSER_ERRORS[err.type];
  if (bodyParserError) {
    return sendError(res, ...bodyParserError);
  }

  if (isDbUnavailableError(err)) {
    logger.warn({ errName: err.name, method: req.method, path: req.path }, 'Database unavailable');
    return sendError(res, 503, 'DB_UNAVAILABLE', 'Service temporarily unavailable');
  }

  logger.error({ err, method: req.method, path: req.path }, 'Unhandled error');
  return sendError(res, 500, 'INTERNAL_ERROR', 'Something went wrong');
}
