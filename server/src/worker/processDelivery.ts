import { randomUUID } from 'node:crypto';
import type { HydratedDocument } from 'mongoose';
import { DELIVERY_LOCK_MS, MAX_DELIVERY_ATTEMPTS, TARGET_TIMEOUT_MS } from '../config/constants.js';
import { Delivery, type DeliveryFields } from '../models/delivery.model.js';
import { Event, type EventFields } from '../models/event.model.js';
import { publishDelivery } from '../services/liveUpdates.service.js';
import { sendToTarget, type TargetResult } from '../services/targetRequest.service.js';
import { buildReplayHeaders } from '../utils/replayHeaders.js';
import { withOriginalQuery } from '../utils/targetUrl.js';
import { decideOutcome, retryDelayMs, type DeliveryResult } from './retryRules.js';

export type ProcessOptions = { allowPrivateTargets: boolean };

type ClaimedDelivery = HydratedDocument<DeliveryFields>;

/**
 * Takes the delivery that has been due longest, or returns null. Finding and locking it is one
 * atomic update, so two workers can never take the same delivery.
 *
 * A delivery still "processing" after its lock ran out belonged to a worker that crashed, so it
 * is taken again. The target may then get it twice, with the same delivery ID.
 */
export async function claimNextDelivery(now = new Date()): Promise<ClaimedDelivery | null> {
  return Delivery.findOneAndUpdate(
    {
      $or: [
        { status: 'pending', nextAttemptAt: { $lte: now } },
        {
          status: 'processing',
          lockedUntil: { $lte: now },
          attemptCount: { $lt: MAX_DELIVERY_ATTEMPTS },
        },
      ],
    },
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

/** Fails deliveries whose worker crashed during the last attempt, so none stay stuck. */
export async function failAbandonedDeliveries(now = new Date()): Promise<void> {
  await Delivery.updateMany(
    {
      status: 'processing',
      lockedUntil: { $lte: now },
      attemptCount: { $gte: MAX_DELIVERY_ATTEMPTS },
    },
    { $set: { status: 'failed', nextAttemptAt: null, lockId: null, lockedUntil: null } },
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

/** Sends a claimed delivery once, saves the result, and schedules a retry if one may help. */
export async function processDelivery(
  delivery: ClaimedDelivery,
  options: ProcessOptions,
): Promise<void> {
  publishDelivery(delivery); // it is now being sent
  const startedAt = new Date();
  const start = performance.now();

  // The TTL index deletes late, so an expired event can still be there.
  const event = await Event.findOne({ _id: delivery.eventId, expiresAt: { $gt: startedAt } });
  const result: DeliveryResult = event
    ? await send(delivery, event, options)
    : { kind: 'error', reason: 'expired', message: 'The saved webhook has expired' };

  const attempt = {
    number: delivery.attemptCount,
    startedAt,
    durationMs: Math.round(performance.now() - start),
    statusCode: result.kind === 'response' ? result.statusCode : null,
    error: result.kind === 'error' ? result.message : null,
    responsePreview: result.kind === 'response' ? result.responsePreview : null,
  };

  const outcome = decideOutcome(result, delivery.attemptCount);
  const nextAttemptAt =
    outcome === 'retry' ? new Date(Date.now() + retryDelayMs(delivery.attemptCount)) : null;

  // Matching lockId means this worker still owns the delivery.
  const { modifiedCount } = await Delivery.updateOne(
    { _id: delivery._id, status: 'processing', lockId: delivery.lockId },
    {
      $set: {
        status: outcome === 'retry' ? 'pending' : outcome,
        nextAttemptAt,
        lockId: null,
        lockedUntil: null,
      },
      $push: { attempts: attempt },
    },
  );
  if (modifiedCount > 0) publishDelivery(delivery);
}
