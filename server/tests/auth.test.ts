import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import jwt from 'jsonwebtoken';
import request, { type Response } from 'supertest';
import '../src/config/db.js';
import { User } from '../src/models/user.model.js';
import { ensureIndexes } from '../src/models/index.js';
import { SESSION_COOKIE_NAME } from '../src/config/constants.js';
import { createSessionToken } from '../src/services/session.service.js';
import { createTestApp, TEST_SECRET } from './helpers/app.js';
import { startTestDb, stopTestDb } from './helpers/db.js';

const EMAIL = 'dev@example.com';
const PASSWORD = 'correct horse battery';
// Tests that hash a dozen passwords at cost 12 need more than Vitest's 5 s default.
const BCRYPT_HEAVY_TIMEOUT_MS = 30_000;

function setCookies(res: Response): string[] {
  const header = res.headers['set-cookie'];
  return Array.isArray(header) ? header : header ? [header] : [];
}

function sessionCookie(res: Response): string {
  const cookie = setCookies(res).find((c) => c.startsWith(`${SESSION_COOKIE_NAME}=`));
  if (!cookie) throw new Error('No session cookie was set');
  return cookie;
}

/** Just "name=value", as a browser would send it back. */
function cookieHeader(res: Response): string {
  return sessionCookie(res).split(';')[0]!;
}

function withToken(token: string): string {
  return `${SESSION_COOKIE_NAME}=${token}`;
}

async function register(app = createTestApp(), email = EMAIL, password = PASSWORD) {
  return request(app).post('/api/auth/register').send({ email, password });
}

beforeAll(async () => {
  await startTestDb();
  await ensureIndexes();
});
afterEach(async () => {
  await User.deleteMany({});
});
afterAll(stopTestDb);

describe('POST /api/auth/register', () => {
  it('creates the user, returns 201 and sets an httpOnly SameSite=Lax cookie', async () => {
    const res = await register(createTestApp(), '  Dev@Example.COM ');
    expect(res.status).toBe(201);
    expect(res.body.user).toMatchObject({ email: EMAIL });
    expect(res.body.user.id).toEqual(expect.any(String));

    const cookie = sessionCookie(res);
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=Lax/i);
    expect(cookie).not.toMatch(/Secure/i);
    expect(cookie).toMatch(/Max-Age=604800/);
  });

  it('adds Secure to the cookie when secureCookies is on', async () => {
    const res = await register(createTestApp({ secureCookies: true }));
    expect(sessionCookie(res)).toMatch(/Secure/i);
  });

  it.each([
    ['an invalid email', { email: 'not-an-email', password: PASSWORD }],
    ['a 7-character password', { email: EMAIL, password: '1234567' }],
    ['a password over 72 bytes', { email: EMAIL, password: 'é'.repeat(37) }],
    ['a missing password', { email: EMAIL }],
  ])('returns 400 VALIDATION_ERROR for %s', async (_label, body) => {
    const res = await request(createTestApp()).post('/api/auth/register').send(body);
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('lets exactly one of two simultaneous sign-ups with the same email succeed', async () => {
    const app = createTestApp();
    const results = await Promise.all([register(app), register(app, EMAIL.toUpperCase())]);

    expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
    const conflict = results.find((r) => r.status === 409)!;
    expect(conflict.body).toEqual({
      error: { code: 'EMAIL_TAKEN', message: 'Email is already registered' },
    });
    expect(await User.countDocuments({ email: EMAIL })).toBe(1);
  });

  it('rejects a form-encoded body with 415 (CSRF protection)', async () => {
    const res = await request(createTestApp())
      .post('/api/auth/register')
      .type('form')
      .send({ email: EMAIL, password: PASSWORD });
    expect(res.status).toBe(415);
    expect(res.body.error.code).toBe('UNSUPPORTED_MEDIA_TYPE');
    expect(await User.countDocuments()).toBe(0);
  });
});

describe('POST /api/auth/login', () => {
  it('returns 200 with the user and sets the cookie', async () => {
    await register();
    const res = await request(createTestApp())
      .post('/api/auth/login')
      .send({ email: EMAIL, password: PASSWORD });
    expect(res.status).toBe(200);
    expect(res.body.user.email).toBe(EMAIL);
    expect(sessionCookie(res)).toMatch(/HttpOnly/i);
  });

  it('gives the same error for an unknown email and a wrong password', async () => {
    await register();
    const app = createTestApp();
    const unknownEmail = await request(app)
      .post('/api/auth/login')
      .send({ email: 'nobody@example.com', password: PASSWORD });
    const wrongPassword = await request(app)
      .post('/api/auth/login')
      .send({ email: EMAIL, password: 'wrong password' });

    expect(unknownEmail.status).toBe(401);
    expect(wrongPassword.status).toBe(unknownEmail.status);
    expect(wrongPassword.body).toEqual(unknownEmail.body);
    expect(unknownEmail.body).toEqual({
      error: { code: 'INVALID_CREDENTIALS', message: 'Invalid email or password' },
    });
    expect(setCookies(unknownEmail)).toHaveLength(0);
    expect(setCookies(wrongPassword)).toHaveLength(0);
  });
});

describe('passwordHash', () => {
  it('never appears in any response', async () => {
    const app = createTestApp();
    const registered = await register(app);
    const loggedIn = await request(app)
      .post('/api/auth/login')
      .send({ email: EMAIL, password: PASSWORD });
    const me = await request(app).get('/api/auth/me').set('Cookie', cookieHeader(loggedIn));

    for (const res of [registered, loggedIn, me]) {
      expect(res.text).not.toMatch(/passwordHash/);
      expect(res.text).not.toMatch(/\$2[aby]\$/);
      expect(Object.keys(res.body.user).sort()).toEqual(['createdAt', 'email', 'id']);
    }
  });
});

describe('GET /api/auth/me', () => {
  it('survives a page refresh: a new request with only the cookie gets the user', async () => {
    const registered = await register();
    // A refresh is a brand-new request: new app instance, nothing shared but the cookie.
    const res = await request(createTestApp())
      .get('/api/auth/me')
      .set('Cookie', cookieHeader(registered));
    expect(res.status).toBe(200);
    expect(res.body.user).toEqual(registered.body.user);
  });

  it('returns 401 without a cookie', async () => {
    const res = await request(createTestApp()).get('/api/auth/me');
    expect(res.status).toBe(401);
    expect(res.body).toEqual({ error: { code: 'UNAUTHENTICATED', message: 'Not logged in' } });
  });

  describe('returns 401 for a bad cookie', () => {
    async function meWith(makeToken: (userId: string) => string) {
      const { body } = await register();
      return request(createTestApp())
        .get('/api/auth/me')
        .set('Cookie', withToken(makeToken(body.user.id)));
    }

    it('expired', async () => {
      const res = await meWith((id) =>
        jwt.sign({ exp: Math.floor(Date.now() / 1000) - 1 }, TEST_SECRET, {
          algorithm: 'HS256',
          subject: id,
        }),
      );
      expect(res.status).toBe(401);
    });

    it('payload modified (another user id)', async () => {
      const res = await meWith((id) => {
        const [header, , signature] = createSessionToken(id, TEST_SECRET).split('.');
        const forged = Buffer.from(JSON.stringify({ sub: '665f1c2b9a1e4f0012345678' })).toString(
          'base64url',
        );
        return `${header}.${forged}.${signature}`;
      });
      expect(res.status).toBe(401);
    });

    it('signature modified', async () => {
      const res = await meWith((id) => {
        const token = createSessionToken(id, TEST_SECRET);
        // Not the last character: its low bits are base64 padding and may not change the bytes.
        const i = token.lastIndexOf('.') + 1;
        return token.slice(0, i) + (token[i] === 'A' ? 'B' : 'A') + token.slice(i + 1);
      });
      expect(res.status).toBe(401);
    });

    it('signed with another secret', async () => {
      const res = await meWith((id) =>
        createSessionToken(id, 'another-secret-also-32-characters-long'),
      );
      expect(res.status).toBe(401);
    });

    it('valid token for a user that no longer exists', async () => {
      const registered = await register();
      await User.deleteMany({});
      const res = await request(createTestApp())
        .get('/api/auth/me')
        .set('Cookie', cookieHeader(registered));
      expect(res.status).toBe(401);
    });
  });
});

describe('POST /api/auth/logout', () => {
  it('clears the cookie with no request body, and /me then returns 401', async () => {
    const registered = await register();
    const app = createTestApp();
    const res = await request(app).post('/api/auth/logout').set('Cookie', cookieHeader(registered));
    expect(res.status).toBe(204);

    const cleared = sessionCookie(res);
    expect(cleared).toMatch(new RegExp(`^${SESSION_COOKIE_NAME}=;`));
    expect(cleared).toMatch(/Expires=Thu, 01 Jan 1970/);

    const me = await request(app).get('/api/auth/me');
    expect(me.status).toBe(401);
  });
});

describe('rate limits', () => {
  it(
    'returns 429 on the 6th sign-up within an hour',
    async () => {
      const app = createTestApp();
      for (let i = 0; i < 5; i++) {
        const res = await register(app, `user${i}@example.com`);
        expect(res.status).toBe(201);
      }
      const blocked = await register(app, 'user5@example.com');
      expect(blocked.status).toBe(429);
      expect(blocked.body.error.code).toBe('RATE_LIMITED');
    },
    BCRYPT_HEAVY_TIMEOUT_MS,
  );

  it('does not count invalid sign-up input towards the sign-up limit', async () => {
    const app = createTestApp();
    for (let i = 0; i < 6; i++) {
      const res = await request(app).post('/api/auth/register').send({});
      expect(res.status).toBe(400);
    }
    const res = await register(app);
    expect(res.status).toBe(201);
  });

  it(
    'does not count successful logins towards the login limit',
    async () => {
      const app = createTestApp();
      await register(app);
      for (let i = 0; i < 11; i++) {
        const res = await request(app)
          .post('/api/auth/login')
          .send({ email: EMAIL, password: PASSWORD });
        expect(res.status, `login ${i + 1}`).toBe(200);
      }
    },
    BCRYPT_HEAVY_TIMEOUT_MS,
  );

  it(
    'still counts failed logins: the 11th wrong password gets 429',
    async () => {
      const app = createTestApp();
      await register(app);
      for (let i = 0; i < 10; i++) {
        const res = await request(app)
          .post('/api/auth/login')
          .send({ email: EMAIL, password: 'wrong password' });
        expect(res.status).toBe(401);
      }
      const blocked = await request(app)
        .post('/api/auth/login')
        .send({ email: EMAIL, password: PASSWORD });
      expect(blocked.status).toBe(429);
    },
    BCRYPT_HEAVY_TIMEOUT_MS,
  );

  it('returns 429 on the 11th login attempt within 15 minutes', async () => {
    const app = createTestApp();
    for (let i = 0; i < 10; i++) {
      const res = await request(app).post('/api/auth/login').send({});
      expect(res.status).toBe(400);
    }
    const blocked = await request(app).post('/api/auth/login').send({});
    expect(blocked.status).toBe(429);
    expect(blocked.body.error.code).toBe('RATE_LIMITED');
  });
});
