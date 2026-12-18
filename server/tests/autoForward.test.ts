import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import mongoose from 'mongoose';
import request from 'supertest';
import '../src/config/db.js';
import { Delivery } from '../src/models/delivery.model.js';
import { Endpoint, type EndpointFields } from '../src/models/endpoint.model.js';
import { Event } from '../src/models/event.model.js';
import { generateEndpointToken } from '../src/utils/token.js';
import { claimNextDelivery, processDelivery } from '../src/worker/processDelivery.js';
import { createTestApp } from './helpers/app.js';
import { startTestDb, stopTestDb } from './helpers/db.js';
import { startTarget, type Target } from './helpers/target.js';

const app = createTestApp();
const FORWARD_URL = 'https://shop.test/hook';
let target: Target | undefined;

const createEndpoint = (fields: Partial<EndpointFields> = {}) =>
  Endpoint.create({
    userId: new mongoose.Types.ObjectId(),
    name: 'Payments',
    token: generateEndpointToken(),
    autoForward: true,
    forwardUrl: FORWARD_URL,
    ...fields,
  });

async function sendNext() {
  const delivery = await claimNextDelivery();
  await processDelivery(delivery!, { allowPrivateTargets: true });
  return (await Delivery.findById(delivery!._id))!;
}

beforeAll(startTestDb);
afterEach(async () => {
  vi.restoreAllMocks();
  await target?.close();
  target = undefined;
  await Promise.all([Delivery.deleteMany({}), Event.deleteMany({}), Endpoint.deleteMany({})]);
});
afterAll(stopTestDb);

describe('auto-forward', () => {
  it('queues one delivery for the new webhook', async () => {
    const endpoint = await createEndpoint();
    const res = await request(app).post(`/hooks/${endpoint.token}`).send({ order: 42 });
    expect(res.status).toBe(200);

    const deliveries = await Delivery.find();
    expect(deliveries).toHaveLength(1);
    expect(deliveries[0]).toMatchObject({
      targetUrl: FORWARD_URL,
      trigger: 'auto',
      status: 'pending',
    });
    expect(deliveries[0]!.eventId.toString()).toBe(res.body.eventId);
    expect(deliveries[0]!.userId.equals(endpoint.userId)).toBe(true);
    expect(deliveries[0]!.endpointId.equals(endpoint._id)).toBe(true);
  });

  it('only saves the webhook when it is off, even if a URL is set', async () => {
    const { token } = await createEndpoint({ autoForward: false });
    expect((await request(app).post(`/hooks/${token}`).send({})).status).toBe(200);
    expect(await Event.countDocuments()).toBe(1);
    expect(await Delivery.countDocuments()).toBe(0);
  });

  it('asks the sender to retry when queueing fails', async () => {
    const { token } = await createEndpoint();
    vi.spyOn(Delivery, 'create').mockRejectedValue(new Error('quota exceeded on cluster0'));
    const res = await request(app).post(`/hooks/${token}`).send({});
    expect(res.status).toBe(503);
    expect(res.text).not.toMatch(/cluster0/);
  });

  it('delivers the webhook after a failed attempt', async () => {
    let broken = true;
    target = await startTarget((res) => void res.writeHead(broken ? 500 : 200).end());
    const { token } = await createEndpoint({ forwardUrl: target.url });
    await request(app).post(`/hooks/${token}`).send({ order: 42 });

    expect((await sendNext()).status).toBe('pending');
    broken = false;
    await Delivery.updateMany({}, { nextAttemptAt: new Date() }); // skip the wait
    expect((await sendNext()).status).toBe('succeeded');

    expect(target.received.map(({ body }) => body.toString())).toEqual([
      '{"order":42}',
      '{"order":42}',
    ]);
  });
});

describe('loop protection', () => {
  it('saves but does not forward a webhook that HookReplay sent', async () => {
    const { token } = await createEndpoint();
    const res = await request(app)
      .post(`/hooks/${token}`)
      .set('x-hookreplay-delivery-id', 'abc')
      .send({});
    expect(res.status).toBe(200);
    expect(await Event.countDocuments()).toBe(1);
    expect(await Delivery.countDocuments()).toBe(0);
  });

  it('stops after one round when an endpoint forwards to itself', async () => {
    const server = app.listen(0);
    try {
      const { port } = server.address() as { port: number };
      const endpoint = await createEndpoint();
      endpoint.forwardUrl = `http://127.0.0.1:${port}/hooks/${endpoint.token}`;
      await endpoint.save();

      await request(server).post(`/hooks/${endpoint.token}`).send({});
      expect((await sendNext()).status).toBe('succeeded');
      expect(await Event.countDocuments()).toBe(2); // the original and its one forward
      expect(await claimNextDelivery()).toBeNull();
    } finally {
      server.close();
    }
  });
});
