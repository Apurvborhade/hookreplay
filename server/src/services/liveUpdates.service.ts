import { MAX_STREAMS_PER_USER } from '../config/constants.js';

/** Says what changed, never the data itself. The client fetches that through the normal API. */
export type LiveUpdate =
  | { type: 'event.created'; endpointId: string; eventId: string }
  | { type: 'delivery.updated'; endpointId: string; eventId: string; deliveryId: string };

export type Subscriber = {
  send: (update: LiveUpdate) => void;
  /** Called when the server is shutting down. */
  close: () => void;
};

// Kept in memory, so an update only reaches browsers connected to this server process.
const subscribers = new Map<string, Set<Subscriber>>();

/** Returns a function that unsubscribes, or null if the user has too many streams open. */
export function subscribe(userId: string, subscriber: Subscriber): (() => void) | null {
  const own = subscribers.get(userId) ?? new Set<Subscriber>();
  if (own.size >= MAX_STREAMS_PER_USER) return null;
  own.add(subscriber);
  subscribers.set(userId, own);
  return () => {
    own.delete(subscriber);
    if (own.size === 0 && subscribers.get(userId) === own) subscribers.delete(userId);
  };
}

export function publish(userId: string, update: LiveUpdate): void {
  for (const subscriber of subscribers.get(userId) ?? []) subscriber.send(update);
}

type DeliveryIds = Record<'id' | 'userId' | 'endpointId' | 'eventId', { toString(): string }>;

export function publishDelivery({ id, userId, endpointId, eventId }: DeliveryIds): void {
  publish(userId.toString(), {
    type: 'delivery.updated',
    endpointId: endpointId.toString(),
    eventId: eventId.toString(),
    deliveryId: id.toString(),
  });
}

/** Open streams would otherwise keep the server from shutting down. */
export function closeAllStreams(): void {
  for (const own of subscribers.values()) for (const subscriber of own) subscriber.close();
}
