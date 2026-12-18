import { TARGET_URL_MAX_LENGTH } from '../config/constants.js';

/**
 * Shape check for URLs HookReplay will send requests to: http(s) only, no credentials.
 * Private and reserved addresses are checked separately when sending (step 6).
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
