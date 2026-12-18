import { describe, expect, it } from 'vitest';
import { loadEnv } from '../src/config/env.js';

const VALID_URI = 'mongodb://localhost:27017/hookreplay';

describe('loadEnv', () => {
  it('applies defaults when only MONGODB_URI is set', () => {
    expect(loadEnv({ MONGODB_URI: VALID_URI })).toEqual({
      NODE_ENV: 'development',
      PORT: 3000,
      MONGODB_URI: VALID_URI,
    });
  });

  it('accepts an Atlas mongodb+srv URI and a numeric PORT string', () => {
    const env = loadEnv({
      NODE_ENV: 'production',
      PORT: '8080',
      MONGODB_URI: 'mongodb+srv://user:pass@cluster.mongodb.net/db',
    });
    expect(env.PORT).toBe(8080);
    expect(env.NODE_ENV).toBe('production');
  });

  it('rejects a missing MONGODB_URI and names it', () => {
    expect(() => loadEnv({})).toThrow(/MONGODB_URI/);
  });

  it('rejects a URI that is not a MongoDB URI', () => {
    expect(() => loadEnv({ MONGODB_URI: 'http://example.com' })).toThrow(/MONGODB_URI/);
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
  });
});
