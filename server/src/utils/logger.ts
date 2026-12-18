import { pino } from 'pino';

// The logger is created on import, before env.ts runs, so it reads NODE_ENV
// directly. Tests run silently.
export const logger = pino({
  level: process.env.NODE_ENV === 'test' ? 'silent' : 'info',
  // Never log bodies, cookies, passwords or authorization headers (spec section 9).
  redact: {
    paths: [
      'req.headers.authorization',
      'req.headers.cookie',
      'headers.authorization',
      'headers.cookie',
      'body',
      '*.body',
      'password',
      '*.password',
    ],
    censor: '[redacted]',
  },
});
