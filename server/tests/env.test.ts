import { readFileSync } from 'node:fs';
import { parseEnv } from 'node:util';
import { describe, expect, it } from 'vitest';
import { loadEnv } from '../src/config/env.js';

const VALID_URI = 'mongodb://localhost:27017/hookreplay';
const VALID_SECRET = 'x'.repeat(32);
const VALID_PUBLIC_URL = 'https://hooks.example.com';
const REQUIRED = { MONGODB_URI: VALID_URI, JWT_SECRET: VALID_SECRET, PUBLIC_URL: VALID_PUBLIC_URL };

describe('loadEnv', () => {
  it('applies defaults when only the required variables are set', () => {
    expect(loadEnv(REQUIRED)).toEqual({
      NODE_ENV: 'development',
      PORT: 3000,
      MONGODB_URI: VALID_URI,
      JWT_SECRET: VALID_SECRET,
      TRUST_PROXY: 0,
      ALLOW_PRIVATE_TARGETS: false,
      PUBLIC_URL: VALID_PUBLIC_URL,
    });
  });

  it('requires PUBLIC_URL', () => {
    expect(() => loadEnv({ ...REQUIRED, PUBLIC_URL: undefined })).toThrow(/PUBLIC_URL/);
  });

  it.each([
    ['http://localhost:5173', 'http://localhost:5173'],
    ['https://hooks.example.com/', 'https://hooks.example.com'],
  ])('accepts PUBLIC_URL=%s as %s', (value, expected) => {
    expect(loadEnv({ ...REQUIRED, PUBLIC_URL: value }).PUBLIC_URL).toBe(expected);
  });

  it.each([
    'ftp://hooks.example.com',
    'hooks.example.com',
    'https://hooks.example.com/app',
    'https://hooks.example.com?x=1',
    'https://user:pass@hooks.example.com',
  ])('rejects PUBLIC_URL=%s', (value) => {
    expect(() => loadEnv({ ...REQUIRED, PUBLIC_URL: value })).toThrow(/PUBLIC_URL/);
  });

  it('accepts an Atlas mongodb+srv URI and a numeric PORT string', () => {
    const env = loadEnv({
      ...REQUIRED,
      NODE_ENV: 'production',
      PORT: '8080',
      MONGODB_URI: 'mongodb+srv://user:pass@cluster.mongodb.net/db',
    });
    expect(env.PORT).toBe(8080);
    expect(env.NODE_ENV).toBe('production');
  });

  it('rejects a missing MONGODB_URI and names it', () => {
    expect(() => loadEnv({ JWT_SECRET: VALID_SECRET })).toThrow(/MONGODB_URI/);
  });

  it('rejects a URI that is not a MongoDB URI', () => {
    expect(() => loadEnv({ ...REQUIRED, MONGODB_URI: 'http://example.com' })).toThrow(
      /MONGODB_URI/,
    );
  });

  it('rejects a JWT_SECRET shorter than 32 characters', () => {
    expect(() => loadEnv({ ...REQUIRED, JWT_SECRET: 'x'.repeat(31) })).toThrow(/JWT_SECRET/);
  });

  it('rejects the old .env.example placeholder as JWT_SECRET', () => {
    expect(() =>
      loadEnv({ ...REQUIRED, JWT_SECRET: '<replace-with-a-long-random-string>' }),
    ).toThrow(/JWT_SECRET/);
  });

  it('cannot start with .env.example copied unchanged: JWT_SECRET must be filled in', () => {
    const example = parseEnv(readFileSync(new URL('../../.env.example', import.meta.url), 'utf8'));
    expect(() => loadEnv(example)).toThrow(/JWT_SECRET/);
  });

  it('reads TRUST_PROXY as a number of proxy hops', () => {
    expect(loadEnv({ ...REQUIRED, TRUST_PROXY: '1' }).TRUST_PROXY).toBe(1);
  });

  it.each(['true', '-1', '1.5'])('rejects TRUST_PROXY=%s', (value) => {
    expect(() => loadEnv({ ...REQUIRED, TRUST_PROXY: value })).toThrow(/TRUST_PROXY/);
  });

  it('turns ALLOW_PRIVATE_TARGETS on only for exactly "true"', () => {
    const load = (value: string) => loadEnv({ ...REQUIRED, ALLOW_PRIVATE_TARGETS: value });
    expect(load('true').ALLOW_PRIVATE_TARGETS).toBe(true);
    expect(load('false').ALLOW_PRIVATE_TARGETS).toBe(false);
    expect(() => load('1')).toThrow(/ALLOW_PRIVATE_TARGETS/);
  });

  it('lists every invalid variable in one error', () => {
    let message = '';
    try {
      loadEnv({ NODE_ENV: 'staging', PORT: 'abc' });
    } catch (err) {
      message = err instanceof Error ? err.message : '';
    }
    expect(message).toMatch(/NODE_ENV/);
    expect(message).toMatch(/PORT/);
    expect(message).toMatch(/MONGODB_URI/);
    expect(message).toMatch(/JWT_SECRET/);
  });
});
