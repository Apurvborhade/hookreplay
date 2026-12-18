import { afterAll, beforeAll, describe, expect, it } from 'vitest';
// Same import order as server.ts: the db config (buffering off) loads before any model.
import '../src/config/db.js';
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
});
