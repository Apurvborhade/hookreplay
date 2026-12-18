const URL_MAX_LENGTH = 2048;

/** What is wrong with the URL, or null. The server checks again; this gives a faster message. */
export function targetUrlError(value: string): string | null {
  if (value.length > URL_MAX_LENGTH) return 'Use a shorter URL.';
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return 'Enter a full URL starting with http:// or https://.';
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    return 'Only http:// and https:// URLs are allowed.';
  }
  if (url.username || url.password) return 'Remove the username or password from the URL.';
  return null;
}
