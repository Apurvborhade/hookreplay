import { request as httpRequest, type IncomingMessage, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import mongoose from 'mongoose';
import request from 'supertest';
import '../src/config/db.js';
import { MAX_STREAMS_PER_USER, SESSION_COOKIE_NAME } from '../src/config/constants.js';
import { stream as streamController } from '../src/controllers/stream.controller.js';
import { Delivery } from '../src/models/delivery.model.js';
import { Endpoint } from '../src/models/endpoint.model.js';
import { Event } from '../src/models/event.model.js';
import { closeAllStreams, publish } from '../src/services/liveUpdates.service.js';
import { createSessionToken } from '../src/services/session.service.js';
import { generateEndpointToken } from '../src/utils/token.js';
import { claimNextDelivery, processDelivery } from '../src/worker/processDelivery.js';
import { createTestApp, TEST_SECRET } from './helpers/app.js';
import { startTestDb, stopTestDb } from './helpers/db.js';
import { startTarget } from './helpers/target.js';

const ownerId = new mongoose.Types.ObjectId();
const cookieFor = (userId: mongoose.Types.ObjectId) =>
  `${SESSION_COOKIE_NAME}=${createSessionToken(userId.toString(), TEST_SECRET)}`;
const UPDATE = { type: 'event.created', endpointId: 'e', eventId: 'v' } as const;

let server: Server;
let streams: IncomingMessage[] = [];

async function openStream(userId = ownerId) {
  const { port } = server.address() as AddressInfo;
  const res = await new Promise<IncomingMessage>((resolve, reject) => {
    httpRequest({ port, path: '/api/stream', headers: { Cookie: cookieFor(userId) } }, resolve)
      .on('error', reject)
      .end();
  });
  streams.push(res);
  let text = '';
  res.setEncoding('utf8').on('data', (chunk: string) => (text += chunk));
  res.on('error', () => undefined); // the test may cut the connection
  return {
    res,
    updates: () =>
      [...text.matchAll(/^data: (.*)\n\n/gm)].map((m) => JSON.parse(m[1]!) as { type: string }),
  };
}

beforeAll(startTestDb);
beforeEach(async () => {
  server = createTestApp().listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
});
afterEach(async () => {
  for (const res of streams) res.destroy();
  streams = [];
  server.closeAllConnections();
  await new Promise((resolve) => server.close(resolve));
  await Promise.all([Delivery.deleteMany({}), Event.deleteMany({}), Endpoint.deleteMany({})]);
});
afterAll(stopTestDb);

describe('GET /api/stream', () => {
  it('needs a login', async () => {
    expect((await request(server).get('/api/stream')).status).toBe(401);
  });

  it('is an event stream that must not be cached or changed on the way', async () => {
    const { res } = await openStream();
    expect(res.statusCode).toBe(200);
    expect(res.headers['content-type']).toMatch(/^text\/event-stream/);
    expect(res.headers['cache-control']).toBe('no-cache, no-transform');
  });

  it('reports a webhook and each change to its delivery, with ids only', async () => {
    const target = await startTarget();
    const endpoint = await Endpoint.create({
      userId: ownerId,
      name: 'Payments',
      token: generateEndpointToken(),
      autoForward: true,
      forwardUrl: target.url,
    });
    const { updates } = await openStream();
    const { eventId } = (
      await request(server).post(`/hooks/${endpoint.token}`).send({ card: 'secret' })
    ).body;
    const delivery = (await claimNextDelivery())!;
    await processDelivery(delivery, { allowPrivateTargets: true });
    await target.close();

    const ids = { endpointId: endpoint.id, eventId };
    const changed = { type: 'delivery.updated', ...ids, deliveryId: delivery.id };
    // Queued, being sent, finished.
    await vi.waitFor(() =>
      expect(updates()).toEqual([{ type: 'event.created', ...ids }, changed, changed, changed]),
    );
  });

  it('reaches every page of the owner and nobody else', async () => {
    const first = await openStream();
    const second = await openStream();
    const stranger = new mongoose.Types.ObjectId();
    const other = await openStream(stranger);

    publish(ownerId.toString(), UPDATE);
    // Sent last, so once it arrives anything sent earlier by mistake would be there too.
    publish(stranger.toString(), { ...UPDATE, eventId: 'own' });
    await vi.waitFor(() => {
      expect(first.updates()).toEqual([UPDATE]);
      expect(second.updates()).toEqual([UPDATE]);
      expect(other.updates()).toEqual([{ ...UPDATE, eventId: 'own' }]);
    });
  });

  it(`allows ${MAX_STREAMS_PER_USER} at once, and frees a place when one closes`, async () => {
    for (let i = 0; i < MAX_STREAMS_PER_USER; i++) {
      expect((await openStream()).res.statusCode).toBe(200);
    }
    expect((await openStream()).res.statusCode).toBe(429);
    expect((await openStream(new mongoose.Types.ObjectId())).res.statusCode).toBe(200);

    streams[0]!.destroy();
    await vi.waitFor(async () => expect((await openStream()).res.statusCode).toBe(200));
  });

  it('ends when the server shuts down, and later updates are harmless', async () => {
    const { res } = await openStream();
    const ended = new Promise((resolve) => res.once('end', resolve));
    closeAllStreams();
    publish(ownerId.toString(), UPDATE);
    await ended;
  });
});

describe('a long-lived stream', () => {
  afterEach(() => vi.useRealTimers());

  it('sends a heartbeat every 25 seconds and ends after an hour', () => {
    vi.useFakeTimers();
    const res = { write: vi.fn(), end: vi.fn(), on: vi.fn(), set: vi.fn(), flushHeaders: vi.fn() };
    streamController({ userId: 'u1' } as never, res as never);

    vi.advanceTimersByTime(50_000);
    expect(res.write.mock.calls).toEqual([[':\n\n'], [':\n\n']]);
    vi.advanceTimersByTime(60 * 60 * 1000);
    expect(res.end).toHaveBeenCalledTimes(1);

    res.write.mockClear();
    publish('u1', UPDATE);
    vi.advanceTimersByTime(60_000);
    expect(res.write).not.toHaveBeenCalled();
  });
});
