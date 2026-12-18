import { ApiError, apiFetch } from './client';

// Declared here rather than shared with the server (a shared package can come later).
export type Health = {
  status: 'ok' | 'degraded';
  db: 'up' | 'down';
};

function isHealth(value: unknown): value is Health {
  return typeof value === 'object' && value !== null && 'db' in value && 'status' in value;
}

/**
 * A 503 from the health route still means the server answered (only the
 * database is down), so its body is returned, not thrown.
 */
export async function getHealth(): Promise<Health> {
  try {
    return await apiFetch<Health>('/api/health');
  } catch (err) {
    if (err instanceof ApiError && err.status === 503 && isHealth(err.body)) return err.body;
    throw err;
  }
}
