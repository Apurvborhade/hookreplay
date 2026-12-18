import { pingDb } from '../config/db.js';

export type Health = {
  status: 'ok' | 'degraded';
  db: 'up' | 'down';
};

/** Reports whether the server can reach its database. */
export async function getHealth(): Promise<Health> {
  const dbUp = await pingDb();
  return dbUp ? { status: 'ok', db: 'up' } : { status: 'degraded', db: 'down' };
}
