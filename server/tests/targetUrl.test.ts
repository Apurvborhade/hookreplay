import { describe, expect, it } from 'vitest';
import { isAllowedTargetUrl } from '../src/utils/targetUrl.js';
import { generateEndpointToken } from '../src/utils/token.js';

describe('isAllowedTargetUrl', () => {
  it.each([
    'http://example.com/hook',
    'https://example.com/hooks?x=1',
    'https://example.com:8443/',
  ])('accepts %s', (url) => {
    expect(isAllowedTargetUrl(url)).toBe(true);
  });

  it.each([
    'ftp://example.com/file',
    'javascript:alert(1)',
    'file:///etc/passwd',
    'not a url',
    '',
    'https://user:pass@example.com/hook',
    'https://user@example.com/hook',
    'https://:pass@example.com/hook',
    `https://example.com/${'a'.repeat(2048)}`,
  ])('rejects %s', (url) => {
    expect(isAllowedTargetUrl(url)).toBe(false);
  });
});

describe('generateEndpointToken', () => {
  it('is 24 random bytes as 32 URL-safe characters', () => {
    const token = generateEndpointToken();
    expect(token).toMatch(/^[A-Za-z0-9_-]{32}$/);
    expect(Buffer.from(token, 'base64url')).toHaveLength(24);
  });

  it('differs every time', () => {
    const tokens = new Set(Array.from({ length: 100 }, generateEndpointToken));
    expect(tokens.size).toBe(100);
  });
});
