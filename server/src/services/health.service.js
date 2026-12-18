import { pingDb } from '../config/db.js';

/** Reports whether the server can reach its database. */
export async function getHealth() {
  const dbUp = await pingDb();
  return {
    status: dbUp ? 'ok' : 'degraded',
    db: dbUp ? 'up' : 'down',
  };
}
