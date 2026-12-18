import { describe, expect, it } from 'vitest';
import express from 'express';
import request from 'supertest';
import { createTestApp } from './helpers/app.js';
import { AppError } from '../src/utils/AppError.js';
import { errorHandler } from '../src/middleware/errorHandler.js';

function appThatThrows() {
  const app = express();
  app.get('/expected', () => {
    throw new AppError(409, 'EMAIL_TAKEN', 'Email is already registered');
  });
  app.get('/unexpected', async () => {
    throw new Error('connection string mongodb://secret@host leaked');
  });
  app.get('/db-down', async () => {
    const err = new Error('getaddrinfo ENOTFOUND cluster.mongodb.net');
    err.name = 'MongoServerSelectionError';
    throw err;
  });
  app.get('/items/:id', (req, res) => {
    res.json({ id: req.params.id });
  });
  app.use(errorHandler);
  return app;
}

describe('error handling', () => {
  it('returns 404 in the standard shape for an unknown route', async () => {
    const res = await request(createTestApp()).get('/api/does-not-exist');
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: { code: 'NOT_FOUND', message: 'Route not found' } });
  });

  it('keeps the status, code and message of an AppError', async () => {
    const res = await request(appThatThrows()).get('/expected');
    expect(res.status).toBe(409);
    expect(res.body).toEqual({
      error: { code: 'EMAIL_TAKEN', message: 'Email is already registered' },
    });
  });

  it('hides the details of an unexpected error (rejected async handler)', async () => {
    const res = await request(appThatThrows()).get('/unexpected');
    expect(res.status).toBe(500);
    expect(res.body).toEqual({
      error: { code: 'INTERNAL_ERROR', message: 'Something went wrong' },
    });
    expect(JSON.stringify(res.body)).not.toMatch(/secret/);
  });

  it('returns 503 when the database cannot be reached', async () => {
    const res = await request(appThatThrows()).get('/db-down');
    expect(res.status).toBe(503);
    expect(res.body.error.code).toBe('DB_UNAVAILABLE');
    expect(JSON.stringify(res.body)).not.toMatch(/mongodb\.net/);
  });

  it('returns 400 for malformed JSON on /api routes', async () => {
    const res = await request(createTestApp())
      .post('/api/health')
      .set('Content-Type', 'application/json')
      .send('{"broken":');
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_JSON');
  });

  it('returns 415 for JSON in an unsupported charset', async () => {
    const res = await request(createTestApp())
      .post('/api/auth/login')
      .set('Content-Type', 'application/json; charset=latin1')
      .send('{"email":"dev@example.com","password":"x"}');
    expect(res.status).toBe(415);
    expect(res.body).toEqual({
      error: { code: 'UNSUPPORTED_CHARSET', message: 'Request body must be UTF-8' },
    });
  });

  it('returns 400 for a malformed URL parameter', async () => {
    const res = await request(appThatThrows()).get('/items/%zz');
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: { code: 'BAD_REQUEST', message: 'Malformed URL' } });
    expect(JSON.stringify(res.body)).not.toMatch(/%zz/);
  });
});
