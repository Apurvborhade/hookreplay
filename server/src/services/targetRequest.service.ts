import { lookup as dnsLookup } from 'node:dns/promises';
import http from 'node:http';
import https from 'node:https';
import type { LookupAddress } from 'node:dns';
import type { LookupFunction } from 'node:net';
import { RESPONSE_PREVIEW_MAX_BYTES } from '../config/constants.js';
import type { HeaderEntry } from '../utils/headers.js';
import { isPublicAddress } from '../utils/publicAddress.js';
import { decodeUtf8Prefix } from '../utils/text.js';

export type TargetRequest = {
  url: URL;
  method: string;
  headers: readonly HeaderEntry[];
  body: Buffer;
};

export type TargetOptions = {
  allowPrivateTargets: boolean;
  timeoutMs: number;
  /** Replaced in tests. */
  resolve?: (hostname: string) => Promise<LookupAddress[]>;
};

export type TargetResult =
  | { kind: 'response'; statusCode: number; responsePreview: string | null }
  | { kind: 'error'; reason: 'blocked' | 'timeout' | 'network'; message: string };

const resolveAll = (hostname: string) => dnsLookup(hostname, { all: true });

const NETWORK_MESSAGES: Record<string, string> = {
  ENOTFOUND: 'The target host was not found',
  EAI_AGAIN: 'The target host could not be looked up',
  ECONNREFUSED: 'The target refused the connection',
  ECONNRESET: 'The target closed the connection without replying',
  EHOSTUNREACH: 'The target host could not be reached',
  ENETUNREACH: 'The target host could not be reached',
  CERT_HAS_EXPIRED: "The target's TLS certificate has expired",
  DEPTH_ZERO_SELF_SIGNED_CERT: "The target's TLS certificate is not trusted",
  SELF_SIGNED_CERT_IN_CHAIN: "The target's TLS certificate is not trusted",
  UNABLE_TO_VERIFY_LEAF_SIGNATURE: "The target's TLS certificate is not trusted",
  ERR_TLS_CERT_ALTNAME_INVALID: "The target's TLS certificate is for a different host",
};

// Fixed messages: the raw error can include internal addresses.
function networkMessage(err: unknown): string {
  const code = typeof err === 'object' && err !== null && 'code' in err ? String(err.code) : '';
  return NETWORK_MESSAGES[code] ?? 'Could not connect to the target';
}

function rejectOnAbort(signal: AbortSignal): Promise<never> {
  return new Promise((_resolve, reject) => {
    signal.addEventListener('abort', () => reject(signal.reason), { once: true });
  });
}

function exchange(
  { url, method, headers, body }: TargetRequest,
  addresses: LookupAddress[],
  signal: AbortSignal,
): Promise<TargetResult> {
  // Hands back the addresses that were checked. A second DNS lookup could return different
  // ones, which is how DNS rebinding gets past an address check.
  const lookup: LookupFunction = (_hostname, options, callback) => {
    if (options.all) callback(null, addresses);
    else callback(null, addresses[0]!.address, addresses[0]!.family);
  };

  return new Promise((resolve, reject) => {
    let responded = false;
    const client = url.protocol === 'https:' ? https : http;
    const req = client.request(
      {
        host: url.hostname.replace(/^\[|\]$/g, ''), // IPv6 hosts are in brackets in a URL
        port: url.port || undefined,
        path: url.pathname + url.search,
        method,
        // A flat list keeps repeated headers and their order.
        headers: headers.flatMap(({ name, value }) => [name, value]),
        lookup,
        agent: false, // a new connection each time, so every request is checked
        signal,
      },
      (res) => {
        // The status already says whether the target accepted the webhook, so a body that
        // stalls or breaks off must not turn the answer into a failure.
        responded = true;
        const chunks: Buffer[] = [];
        let size = 0;
        const finish = () => {
          const preview = Buffer.concat(chunks).subarray(0, RESPONSE_PREVIEW_MAX_BYTES);
          // Node never follows redirects, so a 3xx arrives here like any other status.
          resolve({
            kind: 'response',
            statusCode: res.statusCode ?? 0,
            responsePreview: decodeUtf8Prefix(preview),
          });
          res.destroy();
        };
        res.on('data', (chunk: Buffer) => {
          chunks.push(chunk);
          size += chunk.length;
          if (size >= RESPONSE_PREVIEW_MAX_BYTES) finish();
        });
        res.on('end', finish);
        res.on('error', finish);
        res.on('close', finish);
      },
    );
    req.on('error', (err) => {
      if (!responded) reject(err);
    });
    req.end(body);
  });
}

/** Sends one request. Expected failures are returned, not thrown. */
export async function sendToTarget(
  request: TargetRequest,
  { allowPrivateTargets, timeoutMs, resolve = resolveAll }: TargetOptions,
): Promise<TargetResult> {
  const signal = AbortSignal.timeout(timeoutMs); // covers DNS, connecting and the reply
  try {
    const hostname = request.url.hostname.replace(/^\[|\]$/g, '');
    const addresses = await Promise.race([resolve(hostname), rejectOnAbort(signal)]);
    const safe =
      addresses.length > 0 &&
      (allowPrivateTargets || addresses.every(({ address }) => isPublicAddress(address)));
    if (!safe) {
      return {
        kind: 'error',
        reason: 'blocked',
        message: 'Blocked: the target is a private or reserved address',
      };
    }
    return await exchange(request, addresses, signal);
  } catch (err) {
    if (signal.aborted) {
      const message = `The target did not reply within ${timeoutMs / 1000} seconds`;
      return { kind: 'error', reason: 'timeout', message };
    }
    return { kind: 'error', reason: 'network', message: networkMessage(err) };
  }
}
