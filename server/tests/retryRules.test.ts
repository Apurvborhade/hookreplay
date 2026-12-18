import { describe, expect, it } from 'vitest';
import { DELIVERY_LOCK_MS, SHUTDOWN_GRACE_MS, TARGET_TIMEOUT_MS } from '../src/config/constants.js';
import { decideOutcome, retryDelayMs, type DeliveryResult } from '../src/worker/retryRules.js';

const reply = (statusCode: number): DeliveryResult => ({
  kind: 'response',
  statusCode,
  responsePreview: null,
});
const error = (reason: 'blocked' | 'timeout' | 'network' | 'expired') =>
  ({ kind: 'error', reason, message: '' }) as DeliveryResult;

describe('decideOutcome', () => {
  it.each([200, 201, 204, 299])('%i succeeds, even on the last attempt', (status) => {
    expect(decideOutcome(reply(status), 1)).toBe('succeeded');
    expect(decideOutcome(reply(status), 5)).toBe('succeeded');
  });

  it.each([
    ['408', reply(408)],
    ['429', reply(429)],
    ['500', reply(500)],
    ['503', reply(503)],
    ['timeout', error('timeout')],
    ['network error', error('network')],
  ])('%s retries up to the 5th attempt, then fails', (_name, result) => {
    expect(decideOutcome(result, 1)).toBe('retry');
    expect(decideOutcome(result, 4)).toBe('retry');
    expect(decideOutcome(result, 5)).toBe('failed');
  });

  it.each([
    ['301', reply(301)],
    ['307', reply(307)],
    ['400', reply(400)],
    ['404', reply(404)],
    ['410', reply(410)],
    ['blocked target', error('blocked')],
    ['expired webhook', error('expired')],
  ])('%s fails at once', (_name, result) => {
    expect(decideOutcome(result, 1)).toBe('failed');
  });
});

describe('retryDelayMs', () => {
  it.each([
    [1, 5_000],
    [2, 30_000],
    [3, 120_000],
    [4, 600_000],
  ])('waits after attempt %i for %i ms plus at most 20%%', (attempt, base) => {
    expect(retryDelayMs(attempt, () => 0)).toBe(base);
    expect(retryDelayMs(attempt, () => 0.5)).toBe(base * 1.1);
    expect(retryDelayMs(attempt, () => 0.999999)).toBeLessThanOrEqual(base * 1.2);
  });
});

it('keeps the lock and the shutdown wait longer than a request can take', () => {
  expect(DELIVERY_LOCK_MS).toBeGreaterThan(TARGET_TIMEOUT_MS);
  expect(SHUTDOWN_GRACE_MS).toBeGreaterThan(TARGET_TIMEOUT_MS);
});
