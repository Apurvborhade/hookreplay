import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import express, { type Express } from 'express';

const PUBLIC_DIR = fileURLToPath(new URL('../public', import.meta.url));
const PAY_TIMEOUT_MS = 10_000;
const LOG_SIZE = 10;

export const ORDER = { id: 42, amount: 50_000, currency: 'INR' } as const; // ₹500 in paise

type LogEntry = { at: string; attempt: string | null; result: string };

/**
 * Returns the URL to send to, or null if it is not an endpoint of this HookReplay. The check
 * matters on a public server: without it, anyone could make the shop send requests anywhere.
 */
function endpointUrl(value: unknown, hookReplayUrl: string): string | null {
  if (typeof value !== 'string' || !URL.canParse(value.trim())) return null;
  const { origin, pathname } = new URL(value.trim());
  if (origin !== new URL(hookReplayUrl).origin || !/^\/hooks\/[^/]+$/.test(pathname)) return null;
  return origin + pathname;
}

function isPaymentForOrder(body: unknown): boolean {
  if (typeof body !== 'object' || body === null) return false;
  const { event, orderId, amount, currency } = body as Record<string, unknown>;
  return (
    event === 'payment.captured' &&
    orderId === ORDER.id &&
    amount === ORDER.amount &&
    currency === ORDER.currency
  );
}

/**
 * A pretend shop with one order, for showing what HookReplay is for. Everything is kept in
 * memory, and it plays two parts: the shop, and the payment company that notifies it.
 */
export function createShop({ hookReplayUrl }: { hookReplayUrl: string }): Express {
  let paid = false;
  let broken = false;
  let log: LogEntry[] = [];
  const processedIds = new Set<string>();

  const app = express();
  app.use(express.static(PUBLIC_DIR));

  const state = () => ({
    order: { ...ORDER, status: paid ? 'PAID' : 'UNPAID' },
    broken,
    log,
    hookReplayUrl,
  });

  app.get('/api/state', (_req, res) => {
    res.json(state());
  });

  // The payment company: the customer has paid, so it sends a webhook to HookReplay.
  app.post('/api/pay', express.json(), async (req, res) => {
    const hookUrl = endpointUrl(req.body?.hookUrl, hookReplayUrl);
    if (!hookUrl) {
      res.status(400).json({
        error: `Paste your endpoint's webhook URL first. It starts with ${hookReplayUrl}/hooks/`,
      });
      return;
    }
    try {
      const reply = await fetch(hookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          event: 'payment.captured',
          paymentId: `pay_${randomUUID()}`,
          orderId: ORDER.id,
          amount: ORDER.amount,
          currency: ORDER.currency,
        }),
        redirect: 'error',
        signal: AbortSignal.timeout(PAY_TIMEOUT_MS),
      });
      if (!reply.ok) {
        res.status(502).json({ error: `HookReplay answered with status ${reply.status}.` });
        return;
      }
      res.json(state());
    } catch {
      res.status(502).json({ error: 'Could not reach HookReplay. Open it, then try again.' });
    }
  });

  app.post('/api/break', (_req, res) => {
    broken = true;
    res.json(state());
  });

  app.post('/api/fix', (_req, res) => {
    broken = false;
    res.json(state());
  });

  // Processed IDs are kept, so a late repeat of an old delivery cannot pay the new order.
  app.post('/api/reset', (_req, res) => {
    paid = false;
    broken = false;
    log = [];
    res.json(state());
  });

  // The shop's webhook route, which HookReplay forwards to.
  app.post('/webhook', express.json(), (req, res) => {
    const deliveryId = req.get('X-HookReplay-Delivery-Id');
    const record = (result: string) => {
      const attempt = req.get('X-HookReplay-Attempt') ?? null;
      log = [{ at: new Date().toISOString(), attempt, result }, ...log].slice(0, LOG_SIZE);
    };

    if (broken) {
      record('Failed: the shop is broken (500)');
      res.status(500).json({ error: 'The shop is broken' });
      return;
    }
    if (!isPaymentForOrder(req.body)) {
      record('Rejected: not a payment for this order (400)');
      res.status(400).json({ error: `Not a payment for order ${ORDER.id}` });
      return;
    }
    // HookReplay can send a delivery twice after a crash. A real shop must not act on it twice.
    if (deliveryId && processedIds.has(deliveryId)) {
      record('Ignored: already processed (200)');
      res.json({ received: true, duplicate: true });
      return;
    }
    if (deliveryId) processedIds.add(deliveryId);
    paid = true;
    record('Accepted: the order is paid (200)');
    res.json({ received: true });
  });

  return app;
}
