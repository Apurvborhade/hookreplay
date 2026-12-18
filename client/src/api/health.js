import { apiFetch } from './client.js';

/**
 * Returns { status, db }. A 503 from the health route still means the server
 * answered (only the database is down), so its body is returned, not thrown.
 */
export async function getHealth() {
  try {
    return await apiFetch('/api/health');
  } catch (err) {
    if (err.status === 503 && err.body?.db) return err.body;
    throw err;
  }
}
