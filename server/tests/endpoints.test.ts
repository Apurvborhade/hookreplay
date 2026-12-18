import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import express from 'express';
import mongoose from 'mongoose';
import request from 'supertest';
import '../src/config/db.js';
import { SESSION_COOKIE_NAME } from '../src/config/constants.js';
import { errorHandler } from '../src/middleware/errorHandler.js';
import { Endpoint } from '../src/models/endpoint.model.js';
import { ensureIndexes } from '../src/models/index.js';
import { User } from '../src/models/user.model.js';
import { createSessionToken } from '../src/services/session.service.js';
import { createTestApp, TEST_PUBLIC_URL, TEST_SECRET } from './helpers/app.js';
import { startTestDb, stopTestDb } from './helpers/db.js';

type TestUser = { id: string; cookie: string };

const app = createTestApp();
let userA: TestUser;
let userB: TestUser;

// Users are created directly (no bcrypt) and given a signed cookie, to keep these tests fast.
async function createUser(email: string): Promise<TestUser> {
  const user = await User.create({ email, passwordHash: 'not-used-in-these-tests' });
  return {
    id: user.id,
    cookie: `${SESSION_COOKIE_NAME}=${createSessionToken(user.id, TEST_SECRET)}`,
  };
}

async function createEndpoint(user: TestUser, body: object = { name: 'Payments' }) {
  const res = await request(app).post('/api/endpoints').set('Cookie', user.cookie).send(body);
  expect(res.status).toBe(201);
  return res.body.endpoint as { id: string; token: string; name: string; url: string };
}

beforeAll(async () => {
  await startTestDb();
  await ensureIndexes();
  userA = await createUser('a@example.com');
  userB = await createUser('b@example.com');
});
afterEach(async () => {
  await Endpoint.deleteMany({});
});
afterAll(stopTestDb);

describe('logged out', () => {
  const someId = new mongoose.Types.ObjectId().toString();

  it.each([
    ['GET', '/api/endpoints'],
    ['POST', '/api/endpoints'],
    ['GET', `/api/endpoints/${someId}`],
    ['PATCH', `/api/endpoints/${someId}`],
    ['DELETE', `/api/endpoints/${someId}`],
  ])('%s %s returns 401', async (method, path) => {
    const req = request(app)[method.toLowerCase() as 'get' | 'post' | 'patch' | 'delete'](path);
    const res = method === 'POST' || method === 'PATCH' ? await req.send({ name: 'x' }) : await req;
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHENTICATED');
  });

  it('creates nothing', async () => {
    await request(app).post('/api/endpoints').send({ name: 'Sneaky' });
    expect(await Endpoint.countDocuments()).toBe(0);
  });
});

describe('ownership: user B cannot touch user A’s endpoint', () => {
  it('GET returns 404', async () => {
    const endpoint = await createEndpoint(userA);
    const res = await request(app).get(`/api/endpoints/${endpoint.id}`).set('Cookie', userB.cookie);
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: { code: 'NOT_FOUND', message: 'Endpoint not found' } });
  });

  it('PATCH returns 404 and changes nothing', async () => {
    const endpoint = await createEndpoint(userA);
    const res = await request(app)
      .patch(`/api/endpoints/${endpoint.id}`)
      .set('Cookie', userB.cookie)
      .send({ name: 'Hijacked', isActive: false });
    expect(res.status).toBe(404);

    const stored = await Endpoint.findById(endpoint.id);
    expect(stored?.name).toBe('Payments');
    expect(stored?.isActive).toBe(true);
  });

  it('DELETE returns 404 and deletes nothing', async () => {
    const endpoint = await createEndpoint(userA);
    const res = await request(app)
      .delete(`/api/endpoints/${endpoint.id}`)
      .set('Cookie', userB.cookie);
    expect(res.status).toBe(404);
    expect(await Endpoint.findById(endpoint.id)).not.toBeNull();
  });

  it('the list only contains the user’s own endpoints', async () => {
    await createEndpoint(userA, { name: 'A endpoint' });
    await createEndpoint(userB, { name: 'B endpoint' });
    const res = await request(app).get('/api/endpoints').set('Cookie', userB.cookie);
    expect(res.body.items.map((e: { name: string }) => e.name)).toEqual(['B endpoint']);
  });
});

describe('userId and token are set by the server only', () => {
  it('POST with userId returns 400 and creates nothing', async () => {
    const res = await request(app)
      .post('/api/endpoints')
      .set('Cookie', userA.cookie)
      .send({ name: 'Payments', userId: userB.id });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(await Endpoint.countDocuments()).toBe(0);
  });

  it('POST with token returns 400 and creates nothing', async () => {
    const res = await request(app)
      .post('/api/endpoints')
      .set('Cookie', userA.cookie)
      .send({ name: 'Payments', token: 'chosen-by-client' });
    expect(res.status).toBe(400);
    expect(await Endpoint.countDocuments()).toBe(0);
  });

  it.each([
    ['token', { token: 'chosen-by-client' }],
    ['userId', { userId: '665f1c2b9a1e4f0012345678' }],
    ['userId alongside a valid change', { name: 'Renamed', userId: '665f1c2b9a1e4f0012345678' }],
  ])('PATCH with %s returns 400 and changes nothing', async (_label, body) => {
    const endpoint = await createEndpoint(userA);
    const res = await request(app)
      .patch(`/api/endpoints/${endpoint.id}`)
      .set('Cookie', userA.cookie)
      .send(body);
    expect(res.status).toBe(400);

    const stored = await Endpoint.findById(endpoint.id);
    expect(stored?.token).toBe(endpoint.token);
    expect(stored?.userId.toString()).toBe(userA.id);
    expect(stored?.name).toBe('Payments');
  });

  it('never returns userId', async () => {
    const endpoint = await createEndpoint(userA);
    const responses = [
      await request(app).get('/api/endpoints').set('Cookie', userA.cookie),
      await request(app).get(`/api/endpoints/${endpoint.id}`).set('Cookie', userA.cookie),
      await request(app)
        .patch(`/api/endpoints/${endpoint.id}`)
        .set('Cookie', userA.cookie)
        .send({ name: 'Renamed' }),
    ];
    for (const res of responses) {
      expect(res.text).not.toMatch(/userId/);
      expect(res.text).not.toContain(userA.id);
    }
  });
});

describe('token and URL', () => {
  it('is 24 random bytes as 32 URL-safe characters, and the URL uses PUBLIC_URL', async () => {
    const endpoint = await createEndpoint(userA);
    expect(endpoint.token).toMatch(/^[A-Za-z0-9_-]{32}$/);
    expect(Buffer.from(endpoint.token, 'base64url')).toHaveLength(24);
    expect(endpoint.url).toBe(`${TEST_PUBLIC_URL}/hooks/${endpoint.token}`);
  });

  it('is different for every endpoint', async () => {
    const first = await createEndpoint(userA);
    const second = await createEndpoint(userA);
    expect(first.token).not.toBe(second.token);
  });
});

describe('invalid ids', () => {
  it.each(['get', 'patch', 'delete'] as const)(
    '%s with a malformed id returns 400, not 500',
    async (method) => {
      const req = request(app)[method]('/api/endpoints/not-an-id').set('Cookie', userA.cookie);
      const res = method === 'patch' ? await req.send({ name: 'x' }) : await req;
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
    },
  );

  it('a well-formed id that does not exist returns 404', async () => {
    const id = new mongoose.Types.ObjectId().toString();
    const res = await request(app).get(`/api/endpoints/${id}`).set('Cookie', userA.cookie);
    expect(res.status).toBe(404);
  });

  it('a Mongoose CastError that reaches the error handler becomes 400 INVALID_ID', async () => {
    const castApp = express();
    castApp.get('/', async () => {
      await Endpoint.findById('not-an-id');
    });
    castApp.use(errorHandler);
    const res = await request(castApp).get('/');
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: { code: 'INVALID_ID', message: 'Invalid id' } });
  });
});

describe('forwardUrl', () => {
  it.each(['http://example.com/hook', 'https://example.com/hooks?x=1'])(
    'accepts %s',
    async (url) => {
      const endpoint = await createEndpoint(userA, {
        name: 'Forwarded',
        autoForward: true,
        forwardUrl: url,
      });
      expect(endpoint).toMatchObject({ autoForward: true, forwardUrl: url });
    },
  );

  it.each([
    'ftp://example.com/file',
    'javascript:alert(1)',
    'file:///etc/passwd',
    'not a url',
    'https://user:pass@example.com/hook',
    'https://user@example.com/hook',
    `https://example.com/${'a'.repeat(2048)}`,
  ])('rejects %s on create and on update', async (url) => {
    const created = await request(app)
      .post('/api/endpoints')
      .set('Cookie', userA.cookie)
      .send({ name: 'Bad', forwardUrl: url });
    expect(created.status).toBe(400);

    const endpoint = await createEndpoint(userA);
    const updated = await request(app)
      .patch(`/api/endpoints/${endpoint.id}`)
      .set('Cookie', userA.cookie)
      .send({ forwardUrl: url });
    expect(updated.status).toBe(400);
    expect((await Endpoint.findById(endpoint.id))?.forwardUrl).toBeNull();
  });

  it('autoForward without a forwardUrl returns 400', async () => {
    const res = await request(app)
      .post('/api/endpoints')
      .set('Cookie', userA.cookie)
      .send({ name: 'Payments', autoForward: true });
    expect(res.status).toBe(400);

    const endpoint = await createEndpoint(userA);
    const updated = await request(app)
      .patch(`/api/endpoints/${endpoint.id}`)
      .set('Cookie', userA.cookie)
      .send({ autoForward: true });
    expect(updated.status).toBe(400);
  });

  it('clearing forwardUrl while autoForward is on returns 400; turning both off works', async () => {
    const endpoint = await createEndpoint(userA, {
      name: 'Forwarded',
      autoForward: true,
      forwardUrl: 'https://example.com/hook',
    });
    const path = `/api/endpoints/${endpoint.id}`;

    const cleared = await request(app)
      .patch(path)
      .set('Cookie', userA.cookie)
      .send({ forwardUrl: null });
    expect(cleared.status).toBe(400);

    const off = await request(app)
      .patch(path)
      .set('Cookie', userA.cookie)
      .send({ autoForward: false, forwardUrl: null });
    expect(off.status).toBe(200);
    expect(off.body.endpoint).toMatchObject({ autoForward: false, forwardUrl: null });
  });
});

describe('managing endpoints', () => {
  it('creates with defaults', async () => {
    const res = await request(app)
      .post('/api/endpoints')
      .set('Cookie', userA.cookie)
      .send({ name: '  Payments  ' });
    expect(res.status).toBe(201);
    expect(res.body.endpoint).toMatchObject({
      name: 'Payments',
      isActive: true,
      autoForward: false,
      forwardUrl: null,
    });
  });

  it.each([
    ['empty', ''],
    ['whitespace', '   '],
    ['101 characters', 'x'.repeat(101)],
  ])('rejects a %s name', async (_label, name) => {
    const res = await request(app)
      .post('/api/endpoints')
      .set('Cookie', userA.cookie)
      .send({ name });
    expect(res.status).toBe(400);
  });

  it('renames, pauses and resumes', async () => {
    const endpoint = await createEndpoint(userA);
    const path = `/api/endpoints/${endpoint.id}`;

    const renamed = await request(app)
      .patch(path)
      .set('Cookie', userA.cookie)
      .send({ name: 'Orders' });
    expect(renamed.body.endpoint.name).toBe('Orders');

    const paused = await request(app)
      .patch(path)
      .set('Cookie', userA.cookie)
      .send({ isActive: false });
    expect(paused.body.endpoint.isActive).toBe(false);

    const resumed = await request(app)
      .patch(path)
      .set('Cookie', userA.cookie)
      .send({ isActive: true });
    expect(resumed.body.endpoint.isActive).toBe(true);
    expect(resumed.body.endpoint.token).toBe(endpoint.token);
  });

  it('an empty PATCH returns 400', async () => {
    const endpoint = await createEndpoint(userA);
    const res = await request(app)
      .patch(`/api/endpoints/${endpoint.id}`)
      .set('Cookie', userA.cookie)
      .send({});
    expect(res.status).toBe(400);
  });

  it('deletes, then GET returns 404', async () => {
    const endpoint = await createEndpoint(userA);
    const path = `/api/endpoints/${endpoint.id}`;
    const deleted = await request(app).delete(path).set('Cookie', userA.cookie);
    expect(deleted.status).toBe(204);
    const res = await request(app).get(path).set('Cookie', userA.cookie);
    expect(res.status).toBe(404);
  });

  it('lists newest first', async () => {
    for (const name of ['First', 'Second', 'Third']) await createEndpoint(userA, { name });
    const res = await request(app).get('/api/endpoints').set('Cookie', userA.cookie);
    expect(res.body.items.map((e: { name: string }) => e.name)).toEqual([
      'Third',
      'Second',
      'First',
    ]);
  });
});
