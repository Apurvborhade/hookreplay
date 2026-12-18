import { TARGET_URL_MAX_LENGTH } from '../config/constants.js';

/**
 * Shape check for URLs HookReplay will send requests to: http(s) only, no credentials.
 * Private and reserved addresses are checked when sending, in targetRequest.service.ts.
 */
export function isAllowedTargetUrl(value: string): boolean {
  if (value.length > TARGET_URL_MAX_LENGTH) return false;
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return false;
  }
  return (url.protocol === 'http:' || url.protocol === 'https:') && !url.username && !url.password;
}

/** The target URL with the webhook's original query added after any query of its own. */
export function withOriginalQuery(targetUrl: string, query: string): URL {
  const url = new URL(targetUrl);
  if (query) url.search = url.search ? `${url.search}&${query}` : query;
  return url;
}
