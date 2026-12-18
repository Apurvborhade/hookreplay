import { afterEach, describe, expect, it, vi } from 'vitest';
import { sendToTarget, type TargetOptions } from '../src/services/targetRequest.service.js';
import { startTarget, type Target } from './helpers/target.js';

let target: Target | undefined;
afterEach(async () => {
  await target?.close();
  target = undefined;
});

function send(url: string, options: Partial<TargetOptions> = {}) {
  const request = {
    url: new URL(url),
    method: 'POST',
    headers: [
      { name: 'Host', value: new URL(url).host },
      { name: 'Content-Length', value: '2' },
    ],
    body: Buffer.from('hi'),
  };
  return sendToTarget(request, { allowPrivateTargets: true, timeoutMs: 2000, ...options });
}

describe('blocked targets', () => {
  it.each(['127.0.0.1', 'localhost', '0x7f.1', '2130706433', '[::ffff:127.0.0.1]'])(
    'never connects to http://%s',
    async (host) => {
      target = await startTarget();
      const result = await send(`http://${host}:${target.port}/`, { allowPrivateTargets: false });
      expect(result).toMatchObject({ kind: 'error', reason: 'blocked' });
      expect(target.received).toHaveLength(0);
    },
  );

  it('blocks a host when only one of its addresses is private', async () => {
    const result = await send('http://mixed.test/', {
      allowPrivateTargets: false,
      resolve: async () => [
        { address: '8.8.8.8', family: 4 },
        { address: '10.0.0.1', family: 4 },
      ],
    });
    expect(result).toMatchObject({ reason: 'blocked' });
  });

  it('connects to the checked address without looking the host up again', async () => {
    target = await startTarget();
    const resolve = vi.fn(async () => [{ address: '127.0.0.1', family: 4 }]);
    // .test names never exist in real DNS, so this only works with the address given here.
    const result = await send(`http://shop.test:${target.port}/`, { resolve });
    expect(result).toMatchObject({ kind: 'response', statusCode: 200 });
    expect(resolve).toHaveBeenCalledTimes(1);
    expect(target.received[0]!.headers.host).toBe(`shop.test:${target.port}`);
  });
});

describe('responses', () => {
  it('reports a redirect and does not follow it', async () => {
    target = await startTarget((res, req) => {
      if (req.url === '/') res.writeHead(302, { Location: '/secret' });
      res.end();
    });
    expect(await send(target.url)).toMatchObject({ kind: 'response', statusCode: 302 });
    expect(target.received.map((r) => r.url)).toEqual(['/']);
  });

  it('keeps only the first 4 KB, even when that splits a character', async () => {
    target = await startTarget((res) => void res.end('x' + '€'.repeat(5000)));
    const result = await send(target.url);
    const preview = result.kind === 'response' ? result.responsePreview : null;
    expect(preview).toMatch(/^x€+$/);
    expect(Buffer.byteLength(preview!)).toBeGreaterThan(4090);
    expect(Buffer.byteLength(preview!)).toBeLessThanOrEqual(4096);
  });

  it('has no preview for a response that is not text', async () => {
    target = await startTarget((res) => void res.end(Buffer.from([0xff, 0xd8, 0x00])));
    expect(await send(target.url)).toMatchObject({ statusCode: 200, responsePreview: null });
  });

  it('keeps the status when the response body stalls', async () => {
    target = await startTarget((res) => void res.write('partial'));
    expect(await send(target.url, { timeoutMs: 200 })).toEqual({
      kind: 'response',
      statusCode: 200,
      responsePreview: 'partial',
    });
  });
});

describe('failures', () => {
  it('times out when the target never replies', async () => {
    target = await startTarget(() => undefined);
    const result = await send(target.url, { timeoutMs: 200 });
    expect(result).toMatchObject({ kind: 'error', reason: 'timeout' });
  });

  it('times out when the DNS lookup hangs', async () => {
    const resolve = () => new Promise<never>(() => undefined);
    const result = await send('http://slow.test/', { timeoutMs: 50, resolve });
    expect(result).toMatchObject({ reason: 'timeout' });
  });

  it('reports a refused connection without exposing the address', async () => {
    const closed = await startTarget();
    await closed.close();
    expect(await send(closed.url)).toEqual({
      kind: 'error',
      reason: 'network',
      message: 'The target refused the connection',
    });
  });

  it('reports a connection closed without a reply', async () => {
    target = await startTarget((res) => void res.destroy());
    expect(await send(target.url)).toMatchObject({ kind: 'error', reason: 'network' });
  });
});
