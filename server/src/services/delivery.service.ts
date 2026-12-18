import { DELIVERY_LIST_LIMIT, DELIVERY_TTL_MS } from '../config/constants.js';
import { Delivery, type DeliveryDocument, type DeliveryFields } from '../models/delivery.model.js';
import { Event } from '../models/event.model.js';
import type { ReplayInput } from '../schemas/delivery.schemas.js';
import { AppError } from '../utils/AppError.js';
import { publishDelivery } from './liveUpdates.service.js';

export type PublicAttempt = {
  number: number;
  startedAt: Date;
  durationMs: number;
  statusCode: number | null;
  error: string | null;
  responsePreview: string | null;
};

export type PublicDelivery = {
  id: string;
  eventId: string;
  targetUrl: string;
  trigger: DeliveryFields['trigger'];
  status: DeliveryFields['status'];
  attemptCount: number;
  nextAttemptAt: Date | null;
  attempts: PublicAttempt[];
  createdAt: Date;
};

// Built field by field, so userId and the worker's lock never reach a response.
export function toPublicDelivery(delivery: DeliveryDocument): PublicDelivery {
  return {
    id: delivery.id,
    eventId: delivery.eventId.toString(),
    targetUrl: delivery.targetUrl,
    trigger: delivery.trigger,
    status: delivery.status,
    attemptCount: delivery.attemptCount,
    nextAttemptAt: delivery.nextAttemptAt ?? null,
    attempts: delivery.attempts.map((attempt) => ({
      number: attempt.number,
      startedAt: attempt.startedAt,
      durationMs: attempt.durationMs,
      statusCode: attempt.statusCode ?? null,
      error: attempt.error ?? null,
      responsePreview: attempt.responsePreview ?? null,
    })),
    createdAt: delivery.createdAt,
  };
}

/** The event's owner and endpoint, or a 404 unless this user owns the event. */
async function getOwnedEvent(userId: string, eventId: string) {
  const event = await Event.findOne({ _id: eventId, userId }).select('userId endpointId').lean();
  if (!event) throw new AppError(404, 'NOT_FOUND', 'Event not found');
  return event;
}

type NewDelivery = Pick<
  DeliveryFields,
  'userId' | 'endpointId' | 'eventId' | 'targetUrl' | 'trigger'
>;

/** Queues a delivery that is due now. */
export async function queueDelivery(delivery: NewDelivery): Promise<DeliveryDocument> {
  const now = Date.now();
  const queued = await Delivery.create({
    ...delivery,
    nextAttemptAt: new Date(now),
    expiresAt: new Date(now + DELIVERY_TTL_MS),
  });
  publishDelivery(queued);
  return queued;
}

/** Queues a replay. The worker sends it, so a slow target never holds up this request. */
export async function queueReplay(
  userId: string,
  eventId: string,
  { targetUrl }: ReplayInput,
): Promise<DeliveryDocument> {
  const event = await getOwnedEvent(userId, eventId);
  return queueDelivery({
    userId: event.userId,
    endpointId: event.endpointId,
    eventId: event._id,
    targetUrl,
    trigger: 'manual',
  });
}

/** The event's latest deliveries, newest first. */
export async function listDeliveries(userId: string, eventId: string): Promise<DeliveryDocument[]> {
  await getOwnedEvent(userId, eventId);
  return Delivery.find({ eventId, userId }).sort({ _id: -1 }).limit(DELIVERY_LIST_LIMIT);
}

export async function getDelivery(userId: string, id: string): Promise<DeliveryDocument> {
  const delivery = await Delivery.findOne({ _id: id, userId });
  if (!delivery) throw new AppError(404, 'NOT_FOUND', 'Delivery not found');
  return delivery;
}
