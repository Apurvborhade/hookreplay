export type ApiErrorBody = {
  error: { code: string; message: string };
};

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

type ApiOptions = Omit<RequestInit, 'body' | 'headers'> & {
  headers?: Record<string, string>;
  json?: unknown;
};

export async function apiFetch<T>(
  path: string,
  { json, headers, ...options }: ApiOptions = {},
): Promise<T> {
  const res = await fetch(path, {
    ...options,
    headers: {
      Accept: 'application/json',
      ...(json !== undefined && { 'Content-Type': 'application/json' }),
      ...headers,
    },
    body: json === undefined ? undefined : JSON.stringify(json),
  });

  // Proxy or crash pages, and 204 responses, have no JSON.
  const body: unknown = await res.json().catch(() => null);

  if (!res.ok) throw new ApiError(res.status, body);
  return body as T;
}
