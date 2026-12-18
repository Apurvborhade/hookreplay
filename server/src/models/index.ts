import { Delivery } from './delivery.model.js';
import { Endpoint } from './endpoint.model.js';
import { Event } from './event.model.js';
import { User } from './user.model.js';

/**
 * Call after connecting. Unique indexes are what make duplicate sign-ups and duplicate
 * endpoint tokens impossible, and the TTL indexes are what
 * delete old events and deliveries. Every new model must be added here.
 */
export async function ensureIndexes(): Promise<void> {
  await Promise.all([
    User.createIndexes(),
    Endpoint.createIndexes(),
    Event.createIndexes(),
    Delivery.createIndexes(),
  ]);
}
