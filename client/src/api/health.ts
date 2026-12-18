import { ApiError, apiFetch } from './client';

export type Health = {
  status: 'ok' | 'degraded';
  db: 'up' | 'down';
};

function isHealth(value: unknown): value is Health {
  return typeof value === 'object' && value !== null && 'db' in value && 'status' in value;
}

export async function getHealth(): Promise<Health> {
  try {
    return await apiFetch<Health>('/api/health');
  } catch (err) {
    // A 503 here still means the server answered; only the database is down.
    if (err instanceof ApiError && err.status === 503 && isHealth(err.body)) return err.body;
    throw err;
  }
}
