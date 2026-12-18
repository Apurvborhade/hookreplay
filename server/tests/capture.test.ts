import { createServer, type Server } from 'node:http';
import { gzipSync } from 'node:zlib';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import mongoose from 'mongoose';
import request from 'supertest';
import {
  CAPTURE_BODY_LIMIT_BYTES,
  CAPTURE_RATE_LIMIT,
  SESSION_COOKIE_NAME,
} from '../src/config/constants.js';
import { Endpoint } from '../src/models/endpoint.model.js';
import { Event } from '../src/models/event.model.js';
import { ensureIndexes } from '../src/models/index.js';
import { createSessionToken } from '../src/services/session.service.js';
import { generateEndpointToken } from '../src/utils/token.js';
import { createTestApp, TEST_SECRET } from './helpers/app.js';
import { startTestDb, stopTestDb } from './helpers/db.js';

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;
const app = createTestApp();

async function createEndpoint(
  fields: { userId?: mongoose.Types.ObjectId; isActive?: boolean } = {},
) {
  return Endpoint.create({
    userId: new mongoose.Types.ObjectId(),
    name: 'Payments',
    token: generateEndpointToken(),
    ...fields,
  });
}

async function onlyEvent() {
  const events = await Event.find();
  expect(events).toHaveLength(1);
  return events[0]!;
}

beforeAll(async () => {
  await startTestDb();
  await ensureIndexes();
});
afterEach(async () => {
  vi.restoreAllMocks();
  await Promise.all([Event.deleteMany({}), Endpoint.deleteMany({})]);
});
afterAll(stopTestDb);

describe('raw body', () => {
  it.each([
    ['JSON with unusual spacing', 'application/json', Buffer.from('{ "b":1,\r\n\t"a" : 1.0 }\n')],
    ['invalid JSON', 'application/json', Buffer.from('{"broken":')],
    ['every byte value', 'application/octet-stream', Buffer.from(Array.from(Array(256).keys()))],
    ['a form', 'application/x-www-form-urlencoded', Buffer.from('a=1&a=2&b=%20x')],
    ['non-UTF-8 text', 'text/plain; charset=latin1', Buffer.from([0x63, 0x61, 0x66, 0xe9])],
  ])('is saved byte for byte: %s', async (_label, contentType, body) => {
    const { token } = await createEndpoint();
    const res = await request(app)
      .post(`/hooks/${token}`)
      .set('Content-Type', contentType)
      // Stops supertest from turning the Buffer into JSON text.
      .serialize((data) => data as unknown as string)
      .send(body);

    expect(res.status).toBe(200);
    const event = await onlyEvent();
    expect(event.body!.toString('hex')).toBe(body.toString('hex'));
    expect(event.size).toBe(body.length);
    expect(event.contentType).toBe(contentType);
  });

  it('is an empty Buffer when the request has no body', async () => {
    const { token } = await createEndpoint();
    expect((await request(app).post(`/hooks/${token}`)).status).toBe(200);

    const event = await onlyEvent();
    expect(Buffer.isBuffer(event.body)).toBe(true);
    expect(event.body).toHaveLength(0);
    expect(event.size).toBe(0);
    expect(event.contentType).toBeNull();
  });
});

describe('what is saved', () => {
  it.each(['get', 'post', 'put', 'patch', 'delete', 'head', 'options'] as const)(
    'accepts %s',
    async (method) => {
      const { token } = await createEndpoint();
      expect((await request(app)[method](`/hooks/${token}`)).status).toBe(200);
      expect((await onlyEvent()).method).toBe(method.toUpperCase());
    },
  );

  it('keeps repeated headers and the exact query string', async () => {
    const { token } = await createEndpoint();
    await request(app)
      .post(`/hooks/${token}?b=2&a=1&a=%20x`)
      .set('X-Trace', ['one', 'two'] as unknown as string);

    const event = await onlyEvent();
    expect(event.query).toBe('b=2&a=1&a=%20x');
    const traces = event.headers.filter((h) => h.name.toLowerCase() === 'x-trace');
    expect(traces.map((h) => h.value)).toEqual(['one', 'two']);
  });

  // The hook URL is on the same site as the app, so a logged-in visitor's browser sends the
  // login cookie to it. Saving it would let an endpoint's owner replay it to their own server.
  it('never includes the login cookie of a visitor, but keeps other cookies', async () => {
    const { token } = await createEndpoint();
    const session = `${SESSION_COOKIE_NAME}=stolen.login.token`;
    const savedCookies = async (cookie: string) => {
      await Event.deleteMany({});
      await request(app).get(`/hooks/${token}`).set('Cookie', cookie);
      const { headers } = await onlyEvent();
      return headers.filter((h) => h.name.toLowerCase() === 'cookie').map((h) => h.value);
    };
    expect(await savedCookies(session)).toEqual([]);
    expect(await savedCookies(`a=1; ${session}; b=2`)).toEqual(['a=1; b=2']);
    expect(await savedCookies(`a=1;${session}`)).toEqual(['a=1']);
    expect(await savedCookies('a=1;  b=2')).toEqual(['a=1;  b=2']); // unchanged
  });

  it('belongs to the endpoint and its owner, and expires after 7 days', async () => {
    const endpoint = await createEndpoint();
    const res = await request(app).post(`/hooks/${endpoint.token}`).send({ order: 42 });

    const event = await onlyEvent();
    expect(res.body).toEqual({ received: true, eventId: event.id });
    expect(event.endpointId.equals(endpoint._id)).toBe(true);
    expect(event.userId.equals(endpoint.userId)).toBe(true);
    expect(event.expiresAt.getTime() - event.receivedAt.getTime()).toBe(SEVEN_DAYS_MS);
  });
});

describe('rejected requests save nothing', () => {
  afterEach(async () => {
    expect(await Event.countDocuments()).toBe(0);
  });

  it('unknown and paused endpoints get the same 404', async () => {
    const paused = await createEndpoint({ isActive: false });
    const unknownRes = await request(app).post(`/hooks/${generateEndpointToken()}`).send({});
    const pausedRes = await request(app).post(`/hooks/${paused.token}`).send({});

    expect(unknownRes.status).toBe(404);
    expect(pausedRes.status).toBe(404);
    expect(pausedRes.body).toEqual(unknownRes.body);
  });

  it('one byte over 256 KB returns 413', async () => {
    const { token } = await createEndpoint();
    const res = await request(app)
      .post(`/hooks/${token}`)
      .set('Content-Type', 'text/plain')
      .send('x'.repeat(CAPTURE_BODY_LIMIT_BYTES + 1));
    expect(res.status).toBe(413);
    expect(res.body.error.code).toBe('PAYLOAD_TOO_LARGE');
  });

  it('a compressed body returns 415', async () => {
    const { token } = await createEndpoint();
    const res = await request(app)
      .post(`/hooks/${token}`)
      .set('Content-Type', 'application/octet-stream')
      .set('Content-Encoding', 'gzip')
      .send(gzipSync('{"order":42}'));
    expect(res.status).toBe(415);
    expect(res.body.error.code).toBe('UNSUPPORTED_ENCODING');
  });
});

it('accepts a body of exactly 256 KB', async () => {
  const { token } = await createEndpoint();
  const res = await request(app)
    .post(`/hooks/${token}`)
    .set('Content-Type', 'text/plain')
    .send('x'.repeat(CAPTURE_BODY_LIMIT_BYTES));
  expect(res.status).toBe(200);
  expect((await onlyEvent()).size).toBe(CAPTURE_BODY_LIMIT_BYTES);
});

describe('replying to the sender', () => {
  it('sends 200 only after the event is saved', async () => {
    const { token } = await createEndpoint();
    const realCreate = Event.create.bind(Event) as (doc: unknown) => Promise<unknown>;
    let finishSaving!: () => void;
    const gate = new Promise<void>((resolve) => (finishSaving = resolve));
    const create = vi.spyOn(Event, 'create').mockImplementation((async (doc: unknown) => {
      await gate;
      return realCreate(doc);
    }) as never);

    let replied = false;
    const pending = request(app)
      .post(`/hooks/${token}`)
      .send({ order: 42 })
      .then((res) => {
        replied = true;
        return res;
      });

    await vi.waitFor(() => expect(create).toHaveBeenCalled());
    // A second full request gives an early reply to the first one time to arrive.
    await request(app).get('/api/does-not-exist');
    expect(replied).toBe(false);

    finishSaving();
    expect((await pending).status).toBe(200);
    expect(await Event.countDocuments()).toBe(1);
  });

  it('returns 503 without details when saving fails', async () => {
    const { token } = await createEndpoint();
    vi.spyOn(Event, 'create').mockRejectedValue(new Error('quota exceeded on cluster0'));

    const res = await request(app).post(`/hooks/${token}`).send({ order: 42 });
    expect(res.status).toBe(503);
    expect(res.body.error.code).toBe('EVENT_NOT_SAVED');
    expect(res.text).not.toMatch(/cluster0/);
  });
});

describe('rate limit', () => {
  let server: Server;
  beforeAll(async () => {
    server = createServer(createTestApp());
    await new Promise<void>((resolve) => server.listen(0, resolve));
  });
  afterAll(() => new Promise((resolve) => server.close(resolve)));

  it(`returns 429 after ${CAPTURE_RATE_LIMIT.limit} requests in a minute`, async () => {
    const url = `/hooks/${generateEndpointToken()}`;
    for (let i = 0; i < CAPTURE_RATE_LIMIT.limit; i++) {
      expect((await request(server).post(url)).status).toBe(404);
    }
    expect((await request(server).post(url)).status).toBe(429);
  });
});

describe('deleting an endpoint', () => {
  function cookieFor(userId: mongoose.Types.ObjectId): string {
    return `${SESSION_COOKIE_NAME}=${createSessionToken(userId.toString(), TEST_SECRET)}`;
  }

  it('deletes its events and no others', async () => {
    const userId = new mongoose.Types.ObjectId();
    const removed = await createEndpoint({ userId });
    const kept = await createEndpoint({ userId });
    await request(app).post(`/hooks/${removed.token}`).send({});
    await request(app).post(`/hooks/${kept.token}`).send({});

    const res = await request(app)
      .delete(`/api/endpoints/${removed.id}`)
      .set('Cookie', cookieFor(userId));
    expect(res.status).toBe(204);
    expect((await onlyEvent()).endpointId.equals(kept._id)).toBe(true);
  });

  it('by another user deletes nothing', async () => {
    const endpoint = await createEndpoint();
    await request(app).post(`/hooks/${endpoint.token}`).send({});

    const res = await request(app)
      .delete(`/api/endpoints/${endpoint.id}`)
      .set('Cookie', cookieFor(new mongoose.Types.ObjectId()));
    expect(res.status).toBe(404);
    expect(await Event.countDocuments()).toBe(1);
  });
});
