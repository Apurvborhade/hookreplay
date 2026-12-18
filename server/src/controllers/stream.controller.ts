import type { Request, Response } from 'express';
import { STREAM_HEARTBEAT_MS, STREAM_MAX_AGE_MS } from '../config/constants.js';
import { currentUserId } from '../middleware/requireAuth.js';
import { subscribe } from '../services/liveUpdates.service.js';
import { AppError } from '../utils/AppError.js';

/** Server-Sent Events: the response stays open, and each update is written to it. */
export function stream(req: Request, res: Response): void {
  const unsubscribe = subscribe(currentUserId(req), {
    send: (update) => res.write(`data: ${JSON.stringify(update)}\n\n`),
    close: end,
  });
  if (!unsubscribe) {
    throw new AppError(429, 'TOO_MANY_STREAMS', 'Too many pages are open for live updates');
  }

  // A line starting with a colon is ignored by the browser. It stops proxies from closing a
  // connection that looks idle.
  const heartbeat = setInterval(() => res.write(':\n\n'), STREAM_HEARTBEAT_MS);
  // Login is only checked when a stream opens. The browser reconnects, so it is checked again.
  const maxAge = setTimeout(end, STREAM_MAX_AGE_MS);

  function cleanUp(): void {
    clearInterval(heartbeat);
    clearTimeout(maxAge);
    unsubscribe?.();
  }
  function end(): void {
    cleanUp(); // first, because writing after the end is an error
    res.end();
  }
  res.on('close', cleanUp);

  res.set({
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache, no-transform',
    'X-Accel-Buffering': 'no', // nginx would otherwise hold updates back
  });
  res.flushHeaders();
}
