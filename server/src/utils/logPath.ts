/** Hides the secret endpoint token, so reading the logs does not let anyone send webhooks. */
export function pathForLog(path: string): string {
  return path.replace(/^\/hooks\/[^/]+/i, '/hooks/[token]');
}
