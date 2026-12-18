import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createShop, ORDER } from '../src/shop.js';

const PAYMENT = {
  event: 'payment.captured',
  orderId: ORDER.id,
  amount: ORDER.amount,
  currency: ORDER.currency,
};

type Shop = ReturnType<typeof createShop>;
const newShop = (hookReplayUrl = 'http://localhost:5173') => createShop({ hookReplayUrl });
const pay = (shop: Shop, hookUrl?: unknown) => request(shop).post('/api/pay').send({ hookUrl });
const statusOf = async (shop: Shop) =>
  (await request(shop).get('/api/state')).body.order.status as string;
const deliver = (shop: Shop, id: string, body: object = PAYMENT) =>
  request(shop).post('/webhook').set('X-HookReplay-Delivery-Id', id).send(body);

let server: Server | undefined;
afterEach(() => {
  server?.close();
  server = undefined;
});

/** Stands in for HookReplay and records what the Pay button sends. */
async function startHookReplay(statusCode: number) {
  const bodies: unknown[] = [];
  server = createServer((req, res) => {
    let text = '';
    req.on('data', (chunk) => (text += chunk));
    req.on('end', () => {
      bodies.push(JSON.parse(text));
      res.writeHead(statusCode).end();
    });
  });
  await new Promise<void>((resolve) => server!.listen(0, '127.0.0.1', resolve));
  const origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  return { origin, hookUrl: `${origin}/hooks/x`, bodies };
}

describe('webhook route', () => {
  it('marks the order as paid', async () => {
    const shop = newShop();
    expect(await statusOf(shop)).toBe('UNPAID');
    expect((await deliver(shop, 'a')).status).toBe(200);
    expect(await statusOf(shop)).toBe('PAID');
  });

  it('answers 500 while broken, then accepts the same delivery once fixed', async () => {
    const shop = newShop();
    await request(shop).post('/api/break');
    expect((await deliver(shop, 'a')).status).toBe(500);
    expect(await statusOf(shop)).toBe('UNPAID');

    await request(shop).post('/api/fix');
    expect((await deliver(shop, 'a')).body).toEqual({ received: true });
    expect(await statusOf(shop)).toBe('PAID');
  });

  it('ignores a delivery it already processed, even after a reset', async () => {
    const shop = newShop();
    await deliver(shop, 'a');
    await request(shop).post('/api/reset');
    expect(await statusOf(shop)).toBe('UNPAID');

    const repeat = await deliver(shop, 'a');
    expect(repeat.status).toBe(200);
    expect(repeat.body.duplicate).toBe(true);
    expect(await statusOf(shop)).toBe('UNPAID');
  });

  it.each([
    ['another order', { ...PAYMENT, orderId: 43 }],
    ['a smaller amount', { ...PAYMENT, amount: 1 }],
    ['another event', { ...PAYMENT, event: 'payment.failed' }],
  ])('rejects %s', async (_label, body) => {
    const shop = newShop();
    expect((await deliver(shop, 'a', body)).status).toBe(400);
    expect(await statusOf(shop)).toBe('UNPAID');
  });
});

describe('pay', () => {
  it('sends a payment that the webhook route accepts, without paying the order itself', async () => {
    const hookReplay = await startHookReplay(200);
    const shop = newShop(hookReplay.origin);
    expect((await pay(shop, ` ${hookReplay.hookUrl} `)).status).toBe(200);
    expect(await statusOf(shop)).toBe('UNPAID'); // only the webhook can change it

    expect(hookReplay.bodies).toHaveLength(1);
    await deliver(shop, 'a', hookReplay.bodies[0] as object);
    expect(await statusOf(shop)).toBe('PAID');
  });

  it('says so when HookReplay refuses the webhook', async () => {
    const { origin, hookUrl } = await startHookReplay(404);
    const res = await pay(newShop(origin), hookUrl);
    expect(res.status).toBe(502);
    expect(res.body.error).toContain('404');
  });

  it('asks for the URL when there is none', async () => {
    const res = await pay(newShop());
    expect(res.status).toBe(400);
    expect(res.body.error).toContain('http://localhost:5173/hooks/');
  });

  it('only sends to endpoints of its own HookReplay', async () => {
    const { origin, bodies } = await startHookReplay(200);
    const { port } = new URL(origin);
    const shop = newShop(origin);
    for (const url of [
      `${origin}/api/auth/logout`,
      `${origin}/hooks/../api/auth/logout`,
      `http://localhost:${port}/hooks/x`, // the same server under another name
      `${origin}@example.com/hooks/x`,
      'https://example.com/hooks/x',
      'file:///hooks/x',
      { url: `${origin}/hooks/x` },
    ]) {
      expect((await pay(shop, url)).status).toBe(400);
    }
    expect(bodies).toEqual([]);
  });
});
