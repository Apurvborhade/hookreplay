export type HeaderEntry = { name: string; value: string };

/**
 * Turns Node's flat rawHeaders list ([name, value, name, value, ...]) into entries.
 * req.headers is not used because it merges or drops repeated headers.
 */
export function toHeaderEntries(rawHeaders: readonly string[]): HeaderEntry[] {
  const entries: HeaderEntry[] = [];
  for (let i = 0; i + 1 < rawHeaders.length; i += 2) {
    entries.push({ name: rawHeaders[i]!, value: rawHeaders[i + 1]! });
  }
  return entries;
}

const SENSITIVE_HEADERS = new Set(['authorization', 'proxy-authorization', 'cookie']);
export const HIDDEN_VALUE = '[hidden]';

/** Hides credentials for display. The stored event keeps the real values for replaying. */
export function maskSensitiveHeaders(headers: readonly HeaderEntry[]): HeaderEntry[] {
  return headers.map(({ name, value }) => ({
    name,
    value: SENSITIVE_HEADERS.has(name.toLowerCase()) ? HIDDEN_VALUE : value,
  }));
}

/** Removes one cookie from the Cookie headers. Headers without it are left exactly as sent. */
export function withoutCookie(headers: readonly HeaderEntry[], cookieName: string): HeaderEntry[] {
  return headers.flatMap((header) => {
    if (header.name.toLowerCase() !== 'cookie') return [header];
    const cookies = header.value.split(';');
    const kept = cookies.filter((cookie) => cookie.split('=')[0]!.trim() !== cookieName);
    if (kept.length === cookies.length) return [header];
    return kept.length > 0 ? [{ name: header.name, value: kept.join(';').trim() }] : [];
  });
}
