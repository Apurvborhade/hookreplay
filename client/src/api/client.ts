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

export async function apiFetch<T>(path: string, options: RequestInit = {}): Promise<T> {
  const res = await fetch(path, {
    ...options,
    headers: { Accept: 'application/json', ...options.headers },
  });

  // Proxy or crash pages may not be JSON.
  const body: unknown = await res.json().catch(() => null);

  if (!res.ok) throw new ApiError(res.status, body);
  return body as T;
}
