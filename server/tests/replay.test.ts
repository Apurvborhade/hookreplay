import { randomBytes } from 'node:crypto';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import mongoose from 'mongoose';
import request from 'supertest';
import '../src/config/db.js';
import { SESSION_COOKIE_NAME } from '../src/config/constants.js';
import { Delivery } from '../src/models/delivery.model.js';
import { Endpoint } from '../src/models/endpoint.model.js';
import { Event } from '../src/models/event.model.js';
import { createSessionToken } from '../src/services/session.service.js';
import { generateEndpointToken } from '../src/utils/token.js';
import { startDeliveryWorker } from '../src/worker/deliveryWorker.js';
import {
  claimNextDelivery,
  failAbandonedDeliveries,
  processDelivery,
} from '../src/worker/processDelivery.js';
import { createTestApp, TEST_SECRET } from './helpers/app.js';
import { startTestDb, stopTestDb } from './helpers/db.js';
import { startTarget, type Target } from './helpers/target.js';

let app = createTestApp();
const ownerId = new mongoose.Types.ObjectId();
const stranger = new mongoose.Types.ObjectId();
const LOCAL = { allowPrivateTargets: true };
let target: Target | undefined;

const cookieFor = (userId: mongoose.Types.ObjectId) =>
  `${SESSION_COOKIE_NAME}=${createSessionToken(userId.toString(), TEST_SECRET)}`;

const get = (path: string, userId = ownerId) =>
  request(app).get(path).set('Cookie', cookieFor(userId));

const replay = (eventId: string, targetUrl: unknown, userId = ownerId, on = app) =>
  request(on)
    .post(`/api/events/${eventId}/replay`)
    .set('Cookie', cookieFor(userId))
    .send({ targetUrl });

/** Captures a real webhook, so replaying is tested on exactly what capture stores. */
async function capture(body: Buffer = Buffer.from('{"order":42}'), query = '') {
  const endpoint = await Endpoint.create({
    userId: ownerId,
    name: 'Payments',
    token: generateEndpointToken(),
  });
  const res = await request(app)
    .put(`/hooks/${endpoint.token}${query}`)
    .set('Content-Type', 'application/octet-stream')
    .set('X-Signature', 'abc123')
    .set('Authorization', 'Bearer real-value')
    .send(body);
  return { endpoint, eventId: res.body.eventId as string };
}

async function runNext(options = LOCAL) {
  const delivery = await claimNextDelivery();
  await processDelivery(delivery!, options);
  return (await Delivery.findById(delivery!._id))!;
}

beforeAll(startTestDb);
beforeEach(() => {
  app = createTestApp(); // a fresh replay limit, so tests cannot use up each other's
});
afterEach(async () => {
  await target?.close();
  target = undefined;
  await Promise.all([Delivery.deleteMany({}), Event.deleteMany({}), Endpoint.deleteMany({})]);
});
afterAll(stopTestDb);

describe('replay API', () => {
  it('queues a delivery, returns 202 and hides internal fields', async () => {
    const { eventId } = await capture();
    const res = await replay(eventId, 'https://shop.test/hook');
    expect(res.status).toBe(202);
    expect(res.body.delivery).toMatchObject({
      eventId,
      targetUrl: 'https://shop.test/hook',
      trigger: 'manual',
      status: 'pending',
      attemptCount: 0,
      attempts: [],
    });
    for (const field of ['userId', 'lockId', 'lockedUntil']) {
      expect(res.body.delivery).not.toHaveProperty(field);
    }
    const stored = await Delivery.findById(res.body.delivery.id);
    const sevenDays = 7 * 24 * 60 * 60 * 1000;
    expect(Math.abs(stored!.expiresAt.getTime() - Date.now() - sevenDays)).toBeLessThan(5000);
  });

  it.each(['', 'shop.test', 'ftp://shop.test', 'https://user:pass@shop.test', 5, undefined])(
    'returns 400 for the target %s',
    async (targetUrl) => {
      const { eventId } = await capture();
      expect((await replay(eventId, targetUrl)).status).toBe(400);
      expect(await Delivery.countDocuments()).toBe(0);
    },
  );

  it('keeps events and deliveries private to their owner', async () => {
    const { eventId } = await capture();
    const { id } = (await replay(eventId, 'https://shop.test')).body.delivery;

    expect((await replay(eventId, 'https://shop.test', stranger)).status).toBe(404);
    expect((await get(`/api/events/${eventId}/deliveries`, stranger)).status).toBe(404);
    expect((await get(`/api/deliveries/${id}`, stranger)).status).toBe(404);
    expect((await get(`/api/deliveries/${id}`)).body.delivery.id).toBe(id);
    expect(await Delivery.countDocuments()).toBe(1);
  });

  it('returns 401 when logged out', async () => {
    const id = new mongoose.Types.ObjectId();
    expect((await request(app).post(`/api/events/${id}/replay`).send({})).status).toBe(401);
    expect((await request(app).get(`/api/events/${id}/deliveries`)).status).toBe(401);
    expect((await request(app).get(`/api/deliveries/${id}`)).status).toBe(401);
  });

  it('lists an event’s deliveries, newest first', async () => {
    const { eventId } = await capture();
    const other = await capture();
    const first = (await replay(eventId, 'https://one.test')).body.delivery.id;
    const second = (await replay(eventId, 'https://two.test')).body.delivery.id;
    await replay(other.eventId, 'https://three.test');

    const res = await get(`/api/events/${eventId}/deliveries`);
    expect(res.body.items.map((d: { id: string }) => d.id)).toEqual([second, first]);
  });

  it('limits replays per user, not per address', async () => {
    const limited = createTestApp();
    const { eventId } = await capture();
    for (let i = 0; i < 30; i++) await replay(eventId, 'https://shop.test', ownerId, limited);
    expect((await replay(eventId, 'https://shop.test', ownerId, limited)).status).toBe(429);
    // 404, not 429: another user at the same address still has their own allowance.
    expect((await replay(eventId, 'https://shop.test', stranger, limited)).status).toBe(404);
  });

  it('deletes deliveries with their endpoint', async () => {
    const { endpoint, eventId } = await capture();
    const other = await capture();
    await replay(eventId, 'https://shop.test');
    await replay(other.eventId, 'https://shop.test');
    await request(app).delete(`/api/endpoints/${endpoint.id}`).set('Cookie', cookieFor(ownerId));
    const left = await Delivery.find();
    expect(left.map((d) => d.eventId.toString())).toEqual([other.eventId]);
  });
});

describe('claiming', () => {
  it('gives each delivery to only one of many workers', async () => {
    const { eventId } = await capture();
    await replay(eventId, 'https://shop.test');
    const claims = await Promise.all(Array.from({ length: 10 }, () => claimNextDelivery()));
    const claimed = claims.filter((c) => c !== null);
    expect(claimed).toHaveLength(1);
    expect(claimed[0]).toMatchObject({ status: 'processing', attemptCount: 1 });
    expect(claimed[0]!.lockId).toEqual(expect.any(String));
  });

  it('leaves deliveries that are not due yet', async () => {
    const { eventId } = await capture();
    await replay(eventId, 'https://shop.test');
    await Delivery.updateMany({}, { nextAttemptAt: new Date(Date.now() + 60_000) });
    expect(await claimNextDelivery()).toBeNull();
  });
});

describe('sending', () => {
  it('sends the same method, query, headers and bytes', async () => {
    target = await startTarget();
    const body = Buffer.concat([Buffer.from('{ "n" : 1.0,\r\n }'), randomBytes(64)]);
    const { eventId } = await capture(body, '?x=1&x=2');
    const { id } = (await replay(eventId, `${target.url}/hook`)).body.delivery;

    const delivery = await runNext();
    expect(delivery).toMatchObject({ status: 'succeeded', lockId: null, nextAttemptAt: null });
    expect(delivery.attempts).toHaveLength(1);
    expect(delivery.attempts[0]).toMatchObject({
      number: 1,
      statusCode: 200,
      error: null,
      responsePreview: 'ok',
    });

    const [sent] = target.received;
    expect(sent!.method).toBe('PUT');
    expect(sent!.url).toBe('/hook?x=1&x=2');
    expect(sent!.body.equals(body)).toBe(true);
    expect(sent!.headers).toMatchObject({
      host: `127.0.0.1:${target.port}`,
      'x-signature': 'abc123',
      authorization: 'Bearer real-value', // hidden on screen, but still replayed
      'x-hookreplay-delivery-id': id,
      'x-hookreplay-attempt': '1',
    });
  });

  it('sends an empty body as empty', async () => {
    target = await startTarget();
    const { eventId } = await capture(Buffer.alloc(0));
    await replay(eventId, target.url);
    expect((await runNext()).status).toBe('succeeded');
    expect(target.received[0]!.body).toHaveLength(0);
    expect(target.received[0]!.headers['content-length']).toBe('0');
  });

  it.each([302, 404])('marks a %i reply as failed without retrying', async (status) => {
    target = await startTarget((res) => void res.writeHead(status).end('no'));
    const { eventId } = await capture();
    await replay(eventId, target.url);
    const delivery = await runNext();
    expect(delivery).toMatchObject({ status: 'failed', nextAttemptAt: null });
    expect(delivery.attempts[0]).toMatchObject({ statusCode: status, responsePreview: 'no' });
  });

  it('blocks a private target and sends nothing', async () => {
    target = await startTarget();
    const { eventId } = await capture();
    await replay(eventId, target.url);
    const delivery = await runNext({ allowPrivateTargets: false });
    expect(delivery.status).toBe('failed');
    expect(delivery.attempts[0]!.error).toMatch(/private or reserved/);
    expect(target.received).toHaveLength(0);
  });

  it('does not send an expired event', async () => {
    target = await startTarget();
    const { eventId } = await capture();
    await replay(eventId, target.url);
    await Event.updateOne({ _id: eventId }, { expiresAt: new Date(Date.now() - 1000) });
    const delivery = await runNext();
    expect(delivery.status).toBe('failed');
    expect(delivery.attempts[0]!.error).toMatch(/expired/);
    expect(target.received).toHaveLength(0);
  });

  it('does not save a result after losing its lock', async () => {
    target = await startTarget();
    const { eventId } = await capture();
    await replay(eventId, target.url);
    const delivery = (await claimNextDelivery())!;
    await Delivery.updateOne({ _id: delivery._id }, { lockId: 'another-worker' });
    await processDelivery(delivery, LOCAL);
    const after = (await Delivery.findById(delivery._id))!;
    expect(after).toMatchObject({ status: 'processing', lockId: 'another-worker' });
    expect(after.attempts).toHaveLength(0);
  });
});

describe('retrying', () => {
  /** Skips the wait before the next attempt. */
  const makeDue = () => Delivery.updateMany({}, { nextAttemptAt: new Date() });

  it('retries a 500 after about 5 seconds with the same delivery ID, then succeeds', async () => {
    let up = false;
    target = await startTarget((res) => void res.writeHead(up ? 200 : 500).end());
    const { eventId } = await capture();
    const { id } = (await replay(eventId, target.url)).body.delivery;

    const before = Date.now();
    const waiting = await runNext();
    expect(waiting).toMatchObject({ status: 'pending', lockId: null, lockedUntil: null });
    const delay = waiting.nextAttemptAt!.getTime() - before;
    expect(delay).toBeGreaterThanOrEqual(5_000);
    expect(delay).toBeLessThan(7_000);
    expect(await claimNextDelivery()).toBeNull(); // not early

    up = true;
    await makeDue();
    const done = await runNext();
    expect(done).toMatchObject({ status: 'succeeded', nextAttemptAt: null });
    expect(done.attempts.map((a) => [a.number, a.statusCode])).toEqual([
      [1, 500],
      [2, 200],
    ]);
    expect(target.received.map((r) => r.headers['x-hookreplay-delivery-id'])).toEqual([id, id]);
    expect(target.received.map((r) => r.headers['x-hookreplay-attempt'])).toEqual(['1', '2']);
  });

  it('gives up after 5 attempts', async () => {
    target = await startTarget((res) => void res.writeHead(503).end());
    const { eventId } = await capture();
    await replay(eventId, target.url);

    const statuses = [];
    for (let i = 0; i < 5; i++) {
      await makeDue();
      statuses.push((await runNext()).status);
    }
    expect(statuses).toEqual(['pending', 'pending', 'pending', 'pending', 'failed']);
    await Delivery.updateMany({}, { nextAttemptAt: new Date() });
    expect(await claimNextDelivery()).toBeNull();
    expect(target.received).toHaveLength(5);
  });
});

describe('crash recovery', () => {
  const LOCK_MS = 30_000;

  /** A delivery whose worker claimed it and then disappeared. */
  async function abandon(attemptCount = 1) {
    const { eventId } = await capture();
    await replay(eventId, target?.url ?? 'https://shop.test');
    const claimed = (await claimNextDelivery())!;
    await Delivery.updateOne({ _id: claimed._id }, { attemptCount });
    return claimed;
  }

  it('takes an abandoned delivery again only after its lock runs out', async () => {
    target = await startTarget();
    const first = await abandon();
    expect(await claimNextDelivery()).toBeNull();

    const later = new Date(Date.now() + LOCK_MS + 1000);
    const second = (await claimNextDelivery(later))!;
    expect(second).toMatchObject({ id: first.id, attemptCount: 2 });
    expect(second.lockId).not.toBe(first.lockId);

    // The first worker was only slow: its late result must not replace the new one.
    await processDelivery(second, LOCAL);
    await processDelivery(first, LOCAL);
    const saved = (await Delivery.findById(first._id))!;
    expect(saved.status).toBe('succeeded');
    expect(saved.attempts.map((a) => a.number)).toEqual([2]);
  });

  it('fails a delivery abandoned on its last attempt', async () => {
    const delivery = await abandon(5);
    const later = new Date(Date.now() + LOCK_MS + 1000);
    expect(await claimNextDelivery(later)).toBeNull();

    await failAbandonedDeliveries(); // still locked: its worker may be running
    expect(await Delivery.findById(delivery._id)).toMatchObject({ status: 'processing' });
    await failAbandonedDeliveries(later);
    expect(await Delivery.findById(delivery._id)).toMatchObject({ status: 'failed', lockId: null });
  });

  it('leaves abandoned deliveries with attempts left for the next claim', async () => {
    const delivery = await abandon(4);
    const later = new Date(Date.now() + LOCK_MS + 1000);
    await failAbandonedDeliveries(later);
    expect((await claimNextDelivery(later))?.id).toBe(delivery.id);
  });
});

describe('worker', () => {
  it('recovers abandoned deliveries by itself', async () => {
    target = await startTarget();
    const { eventId } = await capture();
    await replay(eventId, target.url);
    await replay(eventId, target.url);
    const expired = { lockedUntil: new Date(Date.now() - 1) };
    const one = await claimNextDelivery();
    const two = await claimNextDelivery();
    await Delivery.updateOne({ _id: one!._id }, expired);
    await Delivery.updateOne({ _id: two!._id }, { ...expired, attemptCount: 5 });

    const worker = startDeliveryWorker(LOCAL);
    await vi.waitFor(async () => {
      expect((await Delivery.findById(one!._id))!.status).toBe('succeeded');
      expect((await Delivery.findById(two!._id))!.status).toBe('failed');
    });
    await worker.stop();
    expect(target.received).toHaveLength(1);
  });

  it('sends queued deliveries and finishes the one in progress when stopped', async () => {
    let release = () => {};
    target = await startTarget((res) => {
      release = () => void res.end('done');
    });
    const { eventId } = await capture();
    await replay(eventId, target.url);

    const worker = startDeliveryWorker(LOCAL);
    await vi.waitFor(() => expect(target!.received).toHaveLength(1));
    const stopped = worker.stop();
    release();
    await stopped;
    expect(await Delivery.findOne()).toMatchObject({ status: 'succeeded' });
  });

  it('is not held up by one slow target', async () => {
    target = await startTarget((res, req) => {
      if (req.url === '/fast') res.end();
    });
    const { eventId } = await capture();
    await replay(eventId, `${target.url}/slow`);
    await replay(eventId, `${target.url}/fast`);

    const worker = startDeliveryWorker(LOCAL);
    await vi.waitFor(async () =>
      expect(await Delivery.countDocuments({ status: 'succeeded' })).toBe(1),
    );
    const stopped = worker.stop();
    await target.close();
    await stopped;
    target = undefined;
  });
});
