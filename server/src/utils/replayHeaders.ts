import type { HeaderEntry } from './headers.js';

export const DELIVERY_ID_HEADER = 'X-HookReplay-Delivery-Id';
export const ATTEMPT_HEADER = 'X-HookReplay-Attempt';

// These describe one connection, not the message, so the new request needs its own.
const NOT_FORWARDED = [
  'host',
  'content-length',
  'connection',
  'keep-alive',
  'proxy-authenticate',
  'proxy-authorization',
  'proxy-connection',
  'te',
  'trailer',
  'transfer-encoding',
  'upgrade',
  'expect',
  // Set again below; an event that was itself a replay already has them.
  DELIVERY_ID_HEADER.toLowerCase(),
  ATTEMPT_HEADER.toLowerCase(),
];

/** True for a webhook that HookReplay itself sent. */
export function wasSentByHookReplay(headers: readonly HeaderEntry[]): boolean {
  return headers.some(({ name }) => name.toLowerCase() === DELIVERY_ID_HEADER.toLowerCase());
}

type ReplayHeaderOptions = {
  original: readonly HeaderEntry[];
  host: string;
  bodyLength: number;
  deliveryId: string;
  attempt: number;
};

/** Keeps the sender's headers, including signatures and repeats, except connection-level ones. */
export function buildReplayHeaders(options: ReplayHeaderOptions): HeaderEntry[] {
  const { original, host, bodyLength, deliveryId, attempt } = options;

  const dropped = new Set(NOT_FORWARDED);
  // The Connection header can name more headers that belong to that connection only.
  for (const { name, value } of original) {
    if (name.toLowerCase() !== 'connection') continue;
    for (const listed of value.split(',')) dropped.add(listed.trim().toLowerCase());
  }

  return [
    { name: 'Host', value: host },
    ...original
      .filter(({ name }) => !dropped.has(name.toLowerCase()))
      .map(({ name, value }) => ({ name, value })),
    { name: 'Content-Length', value: String(bodyLength) },
    { name: DELIVERY_ID_HEADER, value: deliveryId },
    { name: ATTEMPT_HEADER, value: String(attempt) },
  ];
}
