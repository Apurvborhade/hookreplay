import { afterAll, beforeAll, describe, expect, it } from 'vitest';
// Same import order as server.ts: the db config (buffering off) loads before any model.
import '../src/config/db.js';
import { Delivery } from '../src/models/delivery.model.js';
import { Endpoint } from '../src/models/endpoint.model.js';
import { Event } from '../src/models/event.model.js';
import { User } from '../src/models/user.model.js';
import { ensureIndexes } from '../src/models/index.js';
import { startTestDb, stopTestDb } from './helpers/db.js';

beforeAll(startTestDb);
afterAll(stopTestDb);

describe('ensureIndexes at startup', () => {
  it('creates the unique email index when models were loaded before connecting', async () => {
    await ensureIndexes();

    const indexes = await User.collection.indexes();
    expect(indexes).toContainEqual(expect.objectContaining({ key: { email: 1 }, unique: true }));
  });

  it('creates the unique token index and the userId index on endpoints', async () => {
    await ensureIndexes();

    const indexes = await Endpoint.collection.indexes();
    expect(indexes).toContainEqual(expect.objectContaining({ key: { token: 1 }, unique: true }));
    expect(indexes).toContainEqual(expect.objectContaining({ key: { userId: 1 } }));
  });

  it('creates the list index and the TTL index on events', async () => {
    await ensureIndexes();

    const indexes = await Event.collection.indexes();
    expect(indexes).toContainEqual(
      expect.objectContaining({ key: { endpointId: 1, receivedAt: -1, _id: -1 } }),
    );
    expect(indexes).toContainEqual(
      expect.objectContaining({ key: { expiresAt: 1 }, expireAfterSeconds: 0 }),
    );
  });

  it('creates the worker, event and TTL indexes on deliveries', async () => {
    await ensureIndexes();

    const indexes = await Delivery.collection.indexes();
    for (const key of [
      { status: 1, nextAttemptAt: 1 },
      { status: 1, lockedUntil: 1 },
      { eventId: 1 },
    ]) {
      expect(indexes).toContainEqual(expect.objectContaining({ key }));
    }
    expect(indexes).toContainEqual(
      expect.objectContaining({ key: { expiresAt: 1 }, expireAfterSeconds: 0 }),
    );
  });
});
