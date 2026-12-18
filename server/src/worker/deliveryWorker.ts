import { setTimeout as sleep } from 'node:timers/promises';
import { WORKER_CONCURRENCY, WORKER_POLL_MS } from '../config/constants.js';
import { logger } from '../utils/logger.js';
import {
  claimNextDelivery,
  failAbandonedDeliveries,
  processDelivery,
  type ProcessOptions,
} from './processDelivery.js';

export type DeliveryWorker = {
  /** Stops taking deliveries and waits for the ones being sent. */
  stop: () => Promise<void>;
};

// Only the error's name: its message could contain request details.
const errorName = (err: unknown) => (err instanceof Error ? err.name : 'UnknownError');

export function startDeliveryWorker(options: ProcessOptions): DeliveryWorker {
  const stopping = new AbortController();
  const active = new Set<Promise<void>>();
  let claimFailing = false;

  function run(delivery: Parameters<typeof processDelivery>[0]): void {
    const job: Promise<void> = processDelivery(delivery, options)
      .catch((err: unknown) => {
        logger.error({ deliveryId: delivery.id, errName: errorName(err) }, 'Delivery crashed');
      })
      .finally(() => active.delete(job));
    active.add(job);
  }

  /** Starts every due delivery, up to the limit, so one slow target does not block the rest. */
  async function startDueDeliveries(): Promise<void> {
    while (!stopping.signal.aborted && active.size < WORKER_CONCURRENCY) {
      const delivery = await claimNextDelivery();
      if (!delivery) return;
      run(delivery);
    }
  }

  async function loop(): Promise<void> {
    while (!stopping.signal.aborted) {
      try {
        await failAbandonedDeliveries();
        await startDueDeliveries();
        claimFailing = false;
      } catch (err) {
        // Logged once per outage, not once per second.
        if (!claimFailing) logger.error({ errName: errorName(err) }, 'Could not claim deliveries');
        claimFailing = true;
      }
      await sleep(WORKER_POLL_MS, undefined, { signal: stopping.signal }).catch(() => undefined);
    }
  }

  const loopDone = loop();

  return {
    async stop() {
      stopping.abort();
      await loopDone;
      await Promise.all(active);
    },
  };
}
