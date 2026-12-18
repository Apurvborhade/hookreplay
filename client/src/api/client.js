/** An HTTP error from our API, carrying the server's { error: { code, message } }. */
export class ApiError extends Error {
  constructor(status, body) {
    super(body?.error?.message ?? `Request failed with status ${status}`);
    this.name = 'ApiError';
    this.status = status;
    this.code = body?.error?.code ?? 'UNKNOWN';
    this.body = body;
  }
}

/**
 * Every API call goes through here: same-origin, JSON in and out.
 * Resolves with the parsed body on 2xx; throws ApiError otherwise.
 */
export async function apiFetch(path, options = {}) {
  const res = await fetch(path, {
    ...options,
    headers: { Accept: 'application/json', ...options.headers },
  });

  // A proxy or crash page may not be JSON; treat that as "no body".
  const body = await res.json().catch(() => null);

  if (!res.ok) throw new ApiError(res.status, body);
  return body;
}
