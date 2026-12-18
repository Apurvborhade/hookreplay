import { describe, expect, it } from 'vitest';
import request from 'supertest';
import type { Express } from 'express';
import { createTestApp } from './helpers/app.js';

// An invalid body fails fast (400) without touching the database, and still counts as a failed login.
function failedLogin(app: Express, forwardedFor: string) {
  return request(app).post('/api/auth/login').set('X-Forwarded-For', forwardedFor).send({});
}

describe('TRUST_PROXY', () => {
  it('with 1 proxy hop, clients behind the proxy get separate login limits', async () => {
    const app = createTestApp({ trustProxy: 1 });
    for (let i = 0; i < 10; i++) {
      expect((await failedLogin(app, '203.0.113.1')).status).toBe(400);
    }
    expect((await failedLogin(app, '203.0.113.1')).status).toBe(429);
    expect((await failedLogin(app, '203.0.113.2')).status).toBe(400);
  });

  it('with 0 (the default), X-Forwarded-For is ignored and cannot escape the limit', async () => {
    const app = createTestApp({ trustProxy: 0 });
    for (let i = 0; i < 10; i++) {
      expect((await failedLogin(app, `198.51.100.${i}`)).status).toBe(400);
    }
    expect((await failedLogin(app, '198.51.100.99')).status).toBe(429);
  });
});
