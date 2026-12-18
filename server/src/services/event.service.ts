import type { QueryFilter } from 'mongoose';
import { Event, type EventDocument, type EventFields } from '../models/event.model.js';
import type { EventListQuery } from '../schemas/event.schemas.js';
import { AppError } from '../utils/AppError.js';
import { encodeCursor } from '../utils/cursor.js';
import { maskSensitiveHeaders, type HeaderEntry } from '../utils/headers.js';
import { decodeUtf8 } from '../utils/text.js';
import { getEndpoint } from './endpoint.service.js';

export type EventSummary = {
  id: string;
  method: string;
  contentType: string | null;
  size: number;
  receivedAt: Date;
};

export type EventPage = { items: EventSummary[]; nextCursor: string | null };

export type EventDetails = EventSummary & {
  endpointId: string;
  query: string;
  headers: HeaderEntry[];
  bodyBase64: string;
  /** null when the body is not valid UTF-8. */
  bodyText: string | null;
  expiresAt: Date;
};

function buildFilter(
  userId: string,
  endpointId: string,
  { method, from, to, cursor }: EventListQuery,
): QueryFilter<EventFields> {
  const conditions: QueryFilter<EventFields>[] = [{ endpointId, userId }];
  if (method) conditions.push({ method });
  if (from) conditions.push({ receivedAt: { $gte: from } });
  if (to) conditions.push({ receivedAt: { $lte: to } });
  if (cursor) {
    // Continue after the last event seen. Unlike skip(), this neither repeats nor misses
    // events when new webhooks arrive between pages.
    conditions.push({
      $or: [
        { receivedAt: { $lt: cursor.receivedAt } },
        { receivedAt: cursor.receivedAt, _id: { $lt: cursor.id } },
      ],
    });
  }
  return { $and: conditions };
}

export async function listEvents(
  userId: string,
  endpointId: string,
  query: EventListQuery,
): Promise<EventPage> {
  await getEndpoint(userId, endpointId); // 404 unless this user owns the endpoint

  // One extra row shows whether there is another page. Bodies are never loaded for a list.
  const rows = await Event.find(buildFilter(userId, endpointId, query))
    .select('method contentType size receivedAt')
    .sort({ receivedAt: -1, _id: -1 })
    .limit(query.limit + 1)
    .lean();

  const items = rows.slice(0, query.limit).map((row) => ({
    id: row._id.toString(),
    method: row.method,
    contentType: row.contentType ?? null,
    size: row.size,
    receivedAt: row.receivedAt,
  }));
  const last = items.at(-1);
  return { items, nextCursor: rows.length > query.limit && last ? encodeCursor(last) : null };
}

function toEventDetails(event: EventDocument): EventDetails {
  const body = event.body ?? Buffer.alloc(0);
  return {
    id: event.id,
    endpointId: event.endpointId.toString(),
    method: event.method,
    query: event.query,
    headers: maskSensitiveHeaders(event.headers),
    contentType: event.contentType ?? null,
    size: event.size,
    bodyBase64: body.toString('base64'),
    bodyText: decodeUtf8(body),
    receivedAt: event.receivedAt,
    expiresAt: event.expiresAt,
  };
}

export async function getEventDetails(userId: string, id: string): Promise<EventDetails> {
  const event = await Event.findOne({ _id: id, userId });
  if (!event) throw new AppError(404, 'NOT_FOUND', 'Event not found');
  return toEventDetails(event);
}
