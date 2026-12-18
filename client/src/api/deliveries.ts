import { apiFetch } from './client';

export type Attempt = {
  number: number;
  startedAt: string;
  durationMs: number;
  statusCode: number | null;
  error: string | null;
  /** null when the response was not text, or there was none. */
  responsePreview: string | null;
};

export type Delivery = {
  id: string;
  eventId: string;
  targetUrl: string;
  trigger: 'manual' | 'auto';
  status: 'pending' | 'processing' | 'succeeded' | 'failed';
  attemptCount: number;
  nextAttemptAt: string | null;
  attempts: Attempt[];
  createdAt: string;
};

const eventPath = (eventId: string) => `/api/events/${encodeURIComponent(eventId)}`;

export async function listDeliveries(eventId: string): Promise<Delivery[]> {
  return (await apiFetch<{ items: Delivery[] }>(`${eventPath(eventId)}/deliveries`)).items;
}

export async function replayEvent(eventId: string, targetUrl: string): Promise<Delivery> {
  return (
    await apiFetch<{ delivery: Delivery }>(`${eventPath(eventId)}/replay`, {
      method: 'POST',
      json: { targetUrl },
    })
  ).delivery;
}
