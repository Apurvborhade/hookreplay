import { EVENT_TTL_MS } from '../config/constants.js';
import { Endpoint } from '../models/endpoint.model.js';
import { Event } from '../models/event.model.js';
import { AppError } from '../utils/AppError.js';
import type { HeaderEntry } from '../utils/headers.js';
import { logger } from '../utils/logger.js';

export type CapturedRequest = {
  method: string;
  query: string;
  headers: HeaderEntry[];
  contentType: string | null;
  body: Buffer;
};

/** Saves the request for the endpoint that owns the token and returns the new event's id. */
export async function captureEvent(token: string, captured: CapturedRequest): Promise<string> {
  const endpoint = await Endpoint.findOne({ token, isActive: true }).select('userId').lean();
  // Paused and unknown endpoints look the same to the sender.
  if (!endpoint) throw new AppError(404, 'NOT_FOUND', 'Endpoint not found');

  const receivedAt = new Date();
  try {
    const event = await Event.create({
      ...captured,
      userId: endpoint.userId,
      endpointId: endpoint._id,
      size: captured.body.length,
      receivedAt,
      expiresAt: new Date(receivedAt.getTime() + EVENT_TTL_MS),
    });
    return event.id;
  } catch (err) {
    // Any failed save is a 503, so the sender knows to retry. Only the error's name is
    // logged, because its message can contain the webhook's contents.
    logger.error(
      { errName: err instanceof Error ? err.name : 'unknown', endpointId: endpoint._id },
      'Could not save webhook',
    );
    throw new AppError(503, 'EVENT_NOT_SAVED', 'Webhook could not be saved. Try again.');
  }
}
