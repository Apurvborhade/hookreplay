import { pino } from 'pino';

// Created on import, before env validation runs, so it reads NODE_ENV directly.
export const logger = pino({
  level: process.env.NODE_ENV === 'test' ? 'silent' : 'info',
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
