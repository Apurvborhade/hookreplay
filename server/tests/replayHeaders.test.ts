import { describe, expect, it } from 'vitest';
import { buildReplayHeaders } from '../src/utils/replayHeaders.js';
import { withOriginalQuery } from '../src/utils/targetUrl.js';

describe('buildReplayHeaders', () => {
  it('keeps message headers and repeats, and replaces connection-level ones', () => {
    const headers = buildReplayHeaders({
      original: [
        { name: 'Host', value: 'hooks.test' },
        { name: 'content-length', value: '999' },
        { name: 'Connection', value: 'keep-alive, X-Per-Hop' },
        { name: 'X-Per-Hop', value: 'drop me' },
        { name: 'Transfer-Encoding', value: 'chunked' },
        { name: 'x-hookreplay-delivery-id', value: 'old' },
        { name: 'X-Signature', value: 'abc' },
        { name: 'Authorization', value: 'Bearer real' },
        { name: 'X-Trace', value: 'one' },
        { name: 'X-Trace', value: 'two' },
      ],
      host: 'shop.test:8080',
      bodyLength: 5,
      deliveryId: 'd1',
      attempt: 2,
    });

    expect(headers).toEqual([
      { name: 'Host', value: 'shop.test:8080' },
      { name: 'X-Signature', value: 'abc' },
      { name: 'Authorization', value: 'Bearer real' },
      { name: 'X-Trace', value: 'one' },
      { name: 'X-Trace', value: 'two' },
      { name: 'Content-Length', value: '5' },
      { name: 'X-HookReplay-Delivery-Id', value: 'd1' },
      { name: 'X-HookReplay-Attempt', value: '2' },
    ]);
  });
});

describe('withOriginalQuery', () => {
  it.each([
    ['https://shop.test/hook', '', 'https://shop.test/hook'],
    ['https://shop.test/hook', 'b=2&a=%20x', 'https://shop.test/hook?b=2&a=%20x'],
    ['https://shop.test/hook?key=1', 'x=1&x=2', 'https://shop.test/hook?key=1&x=1&x=2'],
  ])('joins %s and "%s"', (target, query, expected) => {
    expect(withOriginalQuery(target, query).href).toBe(expected);
  });
});
