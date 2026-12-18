/** The error shape every API route returns. */
export type ApiErrorBody = {
  error: { code: string; message: string };
};

/** An HTTP error from our API. `body` is the parsed response, or null if it was not JSON. */
export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly body: unknown;

  constructor(status: number, body: unknown) {
    const apiBody = isApiErrorBody(body) ? body : null;
    super(apiBody?.error.message ?? `Request failed with status ${status}`);
    this.name = 'ApiError';
    this.status = status;
    this.code = apiBody?.error.code ?? 'UNKNOWN';
    this.body = body;
  }
}

function isApiErrorBody(value: unknown): value is ApiErrorBody {
  if (typeof value !== 'object' || value === null || !('error' in value)) return false;
  const { error } = value;
  return typeof error === 'object' && error !== null && 'message' in error && 'code' in error;
}

/**
 * Every API call goes through here: same-origin, JSON in and out.
 * Resolves with the parsed body on 2xx; throws ApiError otherwise.
 * The caller names the expected type; the server is trusted to send it.
 */
export async function apiFetch<T>(path: string, options: RequestInit = {}): Promise<T> {
  const res = await fetch(path, {
    ...options,
    headers: { Accept: 'application/json', ...options.headers },
  });

  // A proxy or crash page may not be JSON; treat that as "no body".
  const body: unknown = await res.json().catch(() => null);

  if (!res.ok) throw new ApiError(res.status, body);
  return body as T;
}
