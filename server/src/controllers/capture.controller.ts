import type { Request, Response } from 'express';
import { captureEvent } from '../services/capture.service.js';
import { toHeaderEntries } from '../utils/headers.js';

// Kept as sent: parsing and rebuilding the query could change its order or encoding.
function rawQuery(originalUrl: string): string {
  const start = originalUrl.indexOf('?');
  return start === -1 ? '' : originalUrl.slice(start + 1);
}

export async function capture(req: Request<{ token: string }>, res: Response): Promise<void> {
  const eventId = await captureEvent(req.params.token, {
    method: req.method,
    query: rawQuery(req.originalUrl),
    headers: toHeaderEntries(req.rawHeaders),
    contentType: req.get('content-type') ?? null,
    // express.raw leaves req.body undefined when the request has no body.
    body: Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0),
  });
  res.status(200).json({ received: true, eventId });
}
