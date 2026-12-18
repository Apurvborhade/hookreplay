import { describe, expect, it } from 'vitest';
import jwt from 'jsonwebtoken';
import { createSessionToken, verifySessionToken } from '../src/services/session.service.js';

const SECRET = 'test-secret-that-is-at-least-32-chars';
const USER_ID = '665f1c2b9a1e4f0012345678';

function flipChar(text: string, index: number): string {
  const char = text[index] === 'A' ? 'B' : 'A';
  return text.slice(0, index) + char + text.slice(index + 1);
}

describe('session tokens', () => {
  it('round-trips the user id', () => {
    expect(verifySessionToken(createSessionToken(USER_ID, SECRET), SECRET)).toBe(USER_ID);
  });

  it('rejects an expired token', () => {
    const expired = jwt.sign({ exp: Math.floor(Date.now() / 1000) - 60 }, SECRET, {
      algorithm: 'HS256',
      subject: USER_ID,
    });
    expect(verifySessionToken(expired, SECRET)).toBeNull();
  });

  it('rejects a token whose payload was modified', () => {
    const [header, payload, signature] = createSessionToken(USER_ID, SECRET).split('.');
    const otherPayload = Buffer.from(
      JSON.stringify({ ...JSON.parse(Buffer.from(payload!, 'base64url').toString()), sub: 'x' }),
    ).toString('base64url');
    expect(verifySessionToken(`${header}.${otherPayload}.${signature}`, SECRET)).toBeNull();
  });

  it('rejects a token whose signature was modified', () => {
    const token = createSessionToken(USER_ID, SECRET);
    const signatureStart = token.lastIndexOf('.') + 1;
    expect(verifySessionToken(flipChar(token, signatureStart), SECRET)).toBeNull();
  });

  it('rejects a token signed with another secret', () => {
    const forged = createSessionToken(USER_ID, 'another-secret-also-32-characters-long');
    expect(verifySessionToken(forged, SECRET)).toBeNull();
  });

  it('rejects an unsigned "alg: none" token', () => {
    const header = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url');
    const payload = Buffer.from(JSON.stringify({ sub: USER_ID })).toString('base64url');
    expect(verifySessionToken(`${header}.${payload}.`, SECRET)).toBeNull();
  });

  it('rejects garbage', () => {
    expect(verifySessionToken('not-a-token', SECRET)).toBeNull();
  });
});
