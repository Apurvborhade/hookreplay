import { afterEach, expect, it, vi } from 'vitest';
import request from 'supertest';
import { logger } from '../src/utils/logger.js';
// No connection is ever opened in this file.
import { createTestApp } from './helpers/app.js';

afterEach(() => {
  vi.restoreAllMocks();
});

it('a webhook gets 503, not 404, when the database is down', async () => {
  const res = await request(createTestApp()).post('/hooks/any-token').send({ order: 42 });
  expect(res.status).toBe(503);
  expect(res.body.error.code).toBe('DB_UNAVAILABLE');
});

it.each(['/hooks/secret-token', '/HOOKS/secret-token'])(
  'never logs the endpoint token: %s',
  async (path) => {
    const warn = vi.spyOn(logger, 'warn');
    await request(createTestApp()).post(path).send({});

    expect(warn).toHaveBeenCalledOnce();
    expect(JSON.stringify(warn.mock.calls)).toContain('/hooks/[token]');
    expect(JSON.stringify(warn.mock.calls)).not.toContain('secret-token');
  },
);
