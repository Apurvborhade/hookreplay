import { randomUUID } from 'node:crypto';
import type { HydratedDocument } from 'mongoose';
import { DELIVERY_LOCK_MS, TARGET_TIMEOUT_MS } from '../config/constants.js';
import { Delivery, type DeliveryFields } from '../models/delivery.model.js';
import { Event, type EventFields } from '../models/event.model.js';
import { sendToTarget, type TargetResult } from '../services/targetRequest.service.js';
import { buildReplayHeaders } from '../utils/replayHeaders.js';
import { withOriginalQuery } from '../utils/targetUrl.js';

export type ProcessOptions = { allowPrivateTargets: boolean };

type ClaimedDelivery = HydratedDocument<DeliveryFields>;

/**
 * Takes the delivery that has been due longest, or returns null. Finding and locking it is one
 * atomic update, so two workers can never take the same delivery.
 */
export async function claimNextDelivery(now = new Date()): Promise<ClaimedDelivery | null> {
  return Delivery.findOneAndUpdate(
    { status: 'pending', nextAttemptAt: { $lte: now } },
    {
      $set: {
        status: 'processing',
        lockId: randomUUID(),
        lockedUntil: new Date(now.getTime() + DELIVERY_LOCK_MS),
      },
      $inc: { attemptCount: 1 },
    },
    { sort: { nextAttemptAt: 1 }, returnDocument: 'after' },
  );
}

function send(
  delivery: ClaimedDelivery,
  event: HydratedDocument<EventFields>,
  { allowPrivateTargets }: ProcessOptions,
): Promise<TargetResult> {
  const url = withOriginalQuery(delivery.targetUrl, event.query);
  const body = event.body ?? Buffer.alloc(0);
  const headers = buildReplayHeaders({
    original: event.headers,
    host: url.host,
    bodyLength: body.length,
    deliveryId: delivery.id,
    attempt: delivery.attemptCount,
  });
  return sendToTarget(
    { url, method: event.method, headers, body },
    { allowPrivateTargets, timeoutMs: TARGET_TIMEOUT_MS },
  );
}

const isSuccess = (result: TargetResult) =>
  result.kind === 'response' && result.statusCode >= 200 && result.statusCode < 300;

/** Sends a claimed delivery once and saves the result. TODO(step 7): retry failures. */
export async function processDelivery(
  delivery: ClaimedDelivery,
  options: ProcessOptions,
): Promise<void> {
  const startedAt = new Date();
  const start = performance.now();

  // The TTL index deletes late, so an expired event can still be there.
  const event = await Event.findOne({ _id: delivery.eventId, expiresAt: { $gt: startedAt } });
  const result: TargetResult = event
    ? await send(delivery, event, options)
    : { kind: 'error', reason: 'network', message: 'The saved webhook has expired' };

  const attempt = {
    number: delivery.attemptCount,
    startedAt,
    durationMs: Math.round(performance.now() - start),
    statusCode: result.kind === 'response' ? result.statusCode : null,
    error: result.kind === 'error' ? result.message : null,
    responsePreview: result.kind === 'response' ? result.responsePreview : null,
  };

  // Matching lockId means this worker still owns the delivery.
  await Delivery.updateOne(
    { _id: delivery._id, status: 'processing', lockId: delivery.lockId },
    {
      $set: {
        status: isSuccess(result) ? 'succeeded' : 'failed',
        nextAttemptAt: null,
        lockId: null,
        lockedUntil: null,
      },
      $push: { attempts: attempt },
    },
  );
}
