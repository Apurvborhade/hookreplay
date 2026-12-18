import { useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import type { Endpoint } from '../api/endpoints';
import type { EventFilters, EventSummary } from '../api/events';
import { useEvents } from '../hooks/useEvents';
import { dayBoundary, formatDateTime, formatSize } from '../utils/format';
import CopyButton from './CopyButton';
import EventFilterForm, { type FilterValues } from './EventFilterForm';

function toApiFilters({ method, from, to }: FilterValues): EventFilters {
  return {
    method: method || undefined,
    from: from ? dayBoundary(from, 'start') : undefined,
    to: to ? dayBoundary(to, 'end') : undefined,
  };
}

function NoEventsYet({ endpoint }: { endpoint: Endpoint }) {
  if (!endpoint.isActive) {
    return (
      <p className="empty-state">
        No webhooks yet. This endpoint is paused, so resume it to receive some.
      </p>
    );
  }
  const command = `curl -X POST "${endpoint.url}" -H "Content-Type: application/json" -d '{"order":42,"status":"paid"}'`;
  return (
    <div className="empty-state">
      <p>No webhooks yet. Send a test one from your terminal and it will appear here:</p>
      <pre className="code-block">{command}</pre>
      <CopyButton text={command} label="Copy command" />
    </div>
  );
}

function EventRow({ event }: { event: EventSummary }) {
  return (
    <li>
      <Link to={`/events/${event.id}`} className="event-row">
        <span className="method">{event.method}</span>
        <time dateTime={event.receivedAt}>{formatDateTime(event.receivedAt)}</time>
        <span className="event-meta">
          {event.contentType ?? 'No content type'} · {formatSize(event.size)}
        </span>
      </Link>
    </li>
  );
}

export default function EventList({ endpoint }: { endpoint: Endpoint }) {
  // Filters live in the URL, so they survive opening an event and coming back.
  const [params, setParams] = useSearchParams();
  const filters: FilterValues = {
    method: params.get('method') ?? '',
    from: params.get('from') ?? '',
    to: params.get('to') ?? '',
  };
  const hasFilters = Boolean(filters.method || filters.from || filters.to);

  function changeFilters(changes: Partial<FilterValues>) {
    const next = new URLSearchParams();
    for (const [name, value] of Object.entries({ ...filters, ...changes })) {
      if (value) next.set(name, value);
    }
    setParams(next, { replace: true });
  }

  const events = useEvents(endpoint.id, toApiFilters(filters));
  // Only for the button. Live updates refresh in the background without disabling it.
  const [refreshing, setRefreshing] = useState(false);
  const items = events.data?.pages.flatMap((page) => page.items) ?? [];

  async function refresh() {
    setRefreshing(true);
    await events.refetch();
    setRefreshing(false);
  }

  function renderList() {
    if (events.isPending) return <p role="status">Loading webhooks…</p>;
    // A failed refresh or "Load more" keeps the events that are already on screen.
    if (!events.data) return null;
    if (items.length === 0) {
      return hasFilters ? (
        <p className="empty-state">No webhooks match these filters.</p>
      ) : (
        <NoEventsYet endpoint={endpoint} />
      );
    }
    return (
      <>
        <ul className="event-list">
          {items.map((event) => (
            <EventRow key={event.id} event={event} />
          ))}
        </ul>
        {events.hasNextPage && (
          <button
            type="button"
            onClick={() => events.fetchNextPage()}
            disabled={events.isFetchingNextPage}
          >
            {events.isFetchingNextPage ? 'Loading…' : 'Load more'}
          </button>
        )}
      </>
    );
  }

  return (
    <section className="section" aria-labelledby="webhooks-heading">
      <div className="section-header">
        <h2 id="webhooks-heading" className="section-title">
          Webhooks
        </h2>
        <button type="button" onClick={refresh} disabled={refreshing}>
          {refreshing ? 'Refreshing…' : 'Refresh'}
        </button>
      </div>
      <EventFilterForm
        values={filters}
        onChange={changeFilters}
        onClear={() => setParams({}, { replace: true })}
      />
      {events.error && (
        <p className="form-error" role="alert">
          Could not load webhooks: {events.error.message}
        </p>
      )}
      {renderList()}
    </section>
  );
}
