import { MAX_DELIVERY_ATTEMPTS, RETRY_DELAYS_MS, RETRY_JITTER } from '../config/constants.js';
import type { TargetResult } from '../services/targetRequest.service.js';

export type DeliveryResult = TargetResult | { kind: 'error'; reason: 'expired'; message: string };

export type Outcome = 'succeeded' | 'retry' | 'failed';

/** True for problems that may go away by themselves, such as a server that is down. */
function isTemporary(result: DeliveryResult): boolean {
  if (result.kind === 'error') return result.reason === 'timeout' || result.reason === 'network';
  const { statusCode } = result;
  return statusCode === 408 || statusCode === 429 || statusCode >= 500;
}

/** What to do after attempt number `attempt` (the first is 1). */
export function decideOutcome(result: DeliveryResult, attempt: number): Outcome {
  if (result.kind === 'response' && result.statusCode >= 200 && result.statusCode < 300) {
    return 'succeeded';
  }
  return isTemporary(result) && attempt < MAX_DELIVERY_ATTEMPTS ? 'retry' : 'failed';
}

/**
 * How long to wait after attempt number `attempt`. The random extra spreads retries out, so
 * a server that comes back up is not hit by all of them at once.
 */
export function retryDelayMs(attempt: number, random: () => number = Math.random): number {
  const delay = RETRY_DELAYS_MS[attempt - 1] ?? RETRY_DELAYS_MS.at(-1)!;
  return Math.round(delay * (1 + random() * RETRY_JITTER));
}
