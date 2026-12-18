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
