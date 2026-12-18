import { describe, expect, it } from 'vitest';
import express from 'express';
import mongoose from 'mongoose';
import request from 'supertest';
import '../src/config/db.js';
import { errorHandler } from '../src/middleware/errorHandler.js';

// No connection is ever opened in this file, as when Atlas is unreachable at startup.
const Thing = mongoose.model('Thing', new mongoose.Schema({ name: String }));

function appWithQuery() {
  const app = express();
  app.get('/things', async (_req, res) => {
    res.json(await Thing.findOne());
  });
  app.use(errorHandler);
  return app;
}

describe('query before the first MongoDB connection', () => {
  it('returns 503 DB_UNAVAILABLE, not 500', async () => {
    const res = await request(appWithQuery()).get('/things');
    expect(res.status).toBe(503);
    expect(res.body).toEqual({
      error: { code: 'DB_UNAVAILABLE', message: 'Service temporarily unavailable' },
    });
  });
});
