import { apiFetch } from './client';

export type EventSummary = {
  id: string;
  method: string;
  contentType: string | null;
  size: number;
  receivedAt: string;
};

export type EventPage = { items: EventSummary[]; nextCursor: string | null };

export type WebhookEvent = EventSummary & {
  endpointId: string;
  query: string;
  headers: { name: string; value: string }[];
  bodyBase64: string;
  /** null when the body is not text. */
  bodyText: string | null;
  expiresAt: string;
};

/** from and to are ISO date-times. */
export type EventFilters = { method?: string; from?: string; to?: string };

export async function listEvents(
  endpointId: string,
  filters: EventFilters,
  cursor: string | null,
): Promise<EventPage> {
  const params = new URLSearchParams();
  for (const [name, value] of Object.entries(filters)) if (value) params.set(name, value);
  if (cursor) params.set('cursor', cursor);
  const query = params.size > 0 ? `?${params}` : '';
  return apiFetch<EventPage>(`/api/endpoints/${encodeURIComponent(endpointId)}/events${query}`);
}

export async function getEvent(id: string): Promise<WebhookEvent> {
  return (await apiFetch<{ event: WebhookEvent }>(`/api/events/${encodeURIComponent(id)}`)).event;
}
