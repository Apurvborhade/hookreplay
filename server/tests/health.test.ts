import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createTestApp } from './helpers/app.js';
import { disconnectDb } from '../src/config/db.js';
import { startTestDb, stopTestDb } from './helpers/db.js';

describe('GET /api/health', () => {
  const app = createTestApp();

  beforeAll(startTestDb);
  afterAll(stopTestDb);

  // Order matters: the second test disconnects the database.
  it('returns 200 when the database is up', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok', db: 'up' });
  });

  it('returns 503 when the database is down', async () => {
    await disconnectDb();
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(503);
    expect(res.body).toEqual({ status: 'degraded', db: 'down' });
  });
});
