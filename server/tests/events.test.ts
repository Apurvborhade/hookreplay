import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import mongoose from 'mongoose';
import request from 'supertest';
import '../src/config/db.js';
import { SESSION_COOKIE_NAME } from '../src/config/constants.js';
import { Endpoint } from '../src/models/endpoint.model.js';
import { Event } from '../src/models/event.model.js';
import { ensureIndexes } from '../src/models/index.js';
import { createSessionToken } from '../src/services/session.service.js';
import { generateEndpointToken } from '../src/utils/token.js';
import { createTestApp, TEST_SECRET } from './helpers/app.js';
import { startTestDb, stopTestDb } from './helpers/db.js';

const app = createTestApp();
const ownerId = new mongoose.Types.ObjectId();
const T0 = Date.parse('2026-12-18T10:00:00.000Z');
const at = (ms: number) => new Date(T0 + ms);

function cookieFor(userId: mongoose.Types.ObjectId): string {
  return `${SESSION_COOKIE_NAME}=${createSessionToken(userId.toString(), TEST_SECRET)}`;
}

function get(path: string, userId = ownerId) {
  return request(app).get(path).set('Cookie', cookieFor(userId));
}

function createEndpoint(userId = ownerId) {
  return Endpoint.create({ userId, name: 'Payments', token: generateEndpointToken() });
}

type Overrides = {
  method?: string;
  receivedAt?: Date;
  body?: Buffer;
  query?: string;
  headers?: { name: string; value: string }[];
};

function createEvent(endpoint: { _id: mongoose.Types.ObjectId }, overrides: Overrides = {}) {
  const body = overrides.body ?? Buffer.from('{"order":42}');
  return Event.create({
    userId: ownerId,
    endpointId: endpoint._id,
    method: 'POST',
    headers: [],
    contentType: 'application/json',
    size: body.length,
    receivedAt: at(0),
    expiresAt: new Date(Date.now() + 60 * 60 * 1000),
    ...overrides,
    body,
  });
}

const ids = (res: { body: { items: { id: string }[] } }) => res.body.items.map((i) => i.id);

beforeAll(async () => {
  await startTestDb();
  await ensureIndexes();
});
afterEach(async () => {
  await Promise.all([Event.deleteMany({}), Endpoint.deleteMany({})]);
});
afterAll(stopTestDb);

describe('access', () => {
  it('returns 401 when logged out', async () => {
    const id = new mongoose.Types.ObjectId().toString();
    for (const path of [`/api/endpoints/${id}/events`, `/api/events/${id}`]) {
      expect((await request(app).get(path)).status).toBe(401);
    }
  });

  it('returns 404 for another user’s events, the same as for missing ones', async () => {
    const endpoint = await createEndpoint();
    const event = await createEvent(endpoint);
    const stranger = new mongoose.Types.ObjectId();

    expect((await get(`/api/endpoints/${endpoint.id}/events`, stranger)).status).toBe(404);
    const other = await get(`/api/events/${event.id}`, stranger);
    const missing = await get(`/api/events/${new mongoose.Types.ObjectId()}`);
    expect(other.status).toBe(404);
    expect(other.body).toEqual(missing.body);
  });

  it('returns 400 for invalid ids', async () => {
    expect((await get('/api/endpoints/nope/events')).status).toBe(400);
    expect((await get('/api/events/nope')).status).toBe(400);
  });
});

describe('event list', () => {
  it('is newest first, only for this endpoint, and without bodies or headers', async () => {
    const endpoint = await createEndpoint();
    const older = await createEvent(endpoint, { receivedAt: at(0) });
    const newer = await createEvent(endpoint, { receivedAt: at(1000) });
    await createEvent(await createEndpoint());

    const res = await get(`/api/endpoints/${endpoint.id}/events`);
    expect(res.status).toBe(200);
    expect(ids(res)).toEqual([newer.id, older.id]);
    expect(res.body.nextCursor).toBeNull();
    expect(Object.keys(res.body.items[0]).sort()).toEqual(
      ['contentType', 'id', 'method', 'receivedAt', 'size'].sort(),
    );
  });

  it('pages without gaps or repeats, even with equal times and new arrivals', async () => {
    const endpoint = await createEndpoint();
    const created = [];
    for (const ms of [0, 5, 5, 5, 9]) {
      created.push(await createEvent(endpoint, { receivedAt: at(ms) }));
    }

    const seen: string[] = [];
    let cursor: string | null = null;
    do {
      const query: string = cursor ? `&cursor=${cursor}` : '';
      const res = await get(`/api/endpoints/${endpoint.id}/events?limit=2${query}`);
      seen.push(...ids(res));
      cursor = res.body.nextCursor;
      await createEvent(endpoint, { receivedAt: at(60_000) }); // arrives while paging
    } while (cursor);

    expect(seen).toHaveLength(5);
    expect(new Set(seen)).toEqual(new Set(created.map((e) => e.id)));
  });

  it('returns no cursor when the last page is exactly full', async () => {
    const endpoint = await createEndpoint();
    await createEvent(endpoint);
    await createEvent(endpoint);
    const res = await get(`/api/endpoints/${endpoint.id}/events?limit=2`);
    expect(res.body.items).toHaveLength(2);
    expect(res.body.nextCursor).toBeNull();
  });

  it('defaults to 20 events', async () => {
    const endpoint = await createEndpoint();
    await Promise.all(Array.from({ length: 21 }, () => createEvent(endpoint)));
    const res = await get(`/api/endpoints/${endpoint.id}/events`);
    expect(res.body.items).toHaveLength(20);
    expect(res.body.nextCursor).toEqual(expect.any(String));
  });

  it('filters by method and by an inclusive time range, also across pages', async () => {
    const endpoint = await createEndpoint();
    await createEvent(endpoint, { receivedAt: at(0) });
    const first = await createEvent(endpoint, { receivedAt: at(10) });
    await createEvent(endpoint, { receivedAt: at(15), method: 'PUT' });
    const last = await createEvent(endpoint, { receivedAt: at(20) });
    await createEvent(endpoint, { receivedAt: at(30) });

    const base = `/api/endpoints/${endpoint.id}/events?limit=1&method=post&from=${at(10).toISOString()}&to=${at(20).toISOString()}`;
    const page1 = await get(base);
    const page2 = await get(`${base}&cursor=${page1.body.nextCursor}`);
    expect([...ids(page1), ...ids(page2)]).toEqual([last.id, first.id]);
    expect(page2.body.nextCursor).toBeNull();
  });

  it('ignores a query operator instead of passing it to MongoDB', async () => {
    const endpoint = await createEndpoint();
    const event = await createEvent(endpoint, { method: 'POST' });
    const res = await get(`/api/endpoints/${endpoint.id}/events?method[$ne]=POST`);
    expect(ids(res)).toEqual([event.id]);
  });

  it.each([
    'limit=0',
    'limit=101',
    'limit=abc',
    'cursor=abc',
    'method=PO%20ST',
    'method=POST&method=PUT',
    'from=yesterday',
    'from=2026-12-19T00:00:00Z&to=2026-12-18T00:00:00Z',
  ])('returns 400 for ?%s', async (query) => {
    const endpoint = await createEndpoint();
    const res = await get(`/api/endpoints/${endpoint.id}/events?${query}`);
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });
});

describe('event details', () => {
  it('returns the exact text body, query and repeated headers', async () => {
    const endpoint = await createEndpoint();
    const body = Buffer.from('{ "name" : "José",\r\n "n":1.0 }');
    const headers = [
      { name: 'X-Trace', value: 'one' },
      { name: 'X-Trace', value: 'two' },
    ];
    const event = await createEvent(endpoint, { body, query: 'b=2&a=%20x', headers });

    const res = await get(`/api/events/${event.id}`);
    expect(res.status).toBe(200);
    expect(res.body.event).toMatchObject({
      id: event.id,
      endpointId: endpoint.id,
      query: 'b=2&a=%20x',
      headers,
      size: body.length,
      bodyText: body.toString('utf8'),
      bodyBase64: body.toString('base64'),
    });
    expect(res.body.event).not.toHaveProperty('userId');
  });

  it('returns bodyText null for bytes that are not UTF-8, with the bytes in Base64', async () => {
    const body = Buffer.from([0xff, 0xd8, 0x00, 0x10]);
    const event = await createEvent(await createEndpoint(), { body });
    const { bodyText, bodyBase64 } = (await get(`/api/events/${event.id}`)).body.event;
    expect(bodyText).toBeNull();
    expect(Buffer.from(bodyBase64, 'base64').equals(body)).toBe(true);
  });

  it('returns an empty body as empty text', async () => {
    const event = await createEvent(await createEndpoint(), { body: Buffer.alloc(0) });
    expect((await get(`/api/events/${event.id}`)).body.event).toMatchObject({
      bodyText: '',
      bodyBase64: '',
      size: 0,
    });
  });

  it('hides credentials in the response but keeps them stored for replaying', async () => {
    const headers = [
      { name: 'authorization', value: 'Bearer secret-1' },
      { name: 'Cookie', value: 'sid=secret-2' },
      { name: 'X-Signature', value: 'abc' },
    ];
    const event = await createEvent(await createEndpoint(), { headers });

    const res = await get(`/api/events/${event.id}`);
    expect(res.text).not.toMatch(/secret-/);
    expect(res.body.event.headers).toEqual([
      { name: 'authorization', value: '[hidden]' },
      { name: 'Cookie', value: '[hidden]' },
      { name: 'X-Signature', value: 'abc' },
    ]);
    const stored = await Event.findById(event.id);
    expect(stored!.headers[0]!.value).toBe('Bearer secret-1');
  });
});
