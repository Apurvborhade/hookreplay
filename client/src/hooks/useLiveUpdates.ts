import { useEffect } from 'react';
import { useQueryClient, type QueryKey } from '@tanstack/react-query';

type LiveUpdate =
  | { type: 'event.created'; endpointId: string; eventId: string }
  | { type: 'delivery.updated'; endpointId: string; eventId: string; deliveryId: string };

const REFRESH_DELAY_MS = 250;
const REOPEN_DELAY_MS = 5_000;

function changedKey(update: LiveUpdate): QueryKey {
  return update.type === 'event.created'
    ? ['endpoints', update.endpointId, 'events']
    : ['events', update.eventId, 'deliveries'];
}

/** Keeps the page up to date: the server says what changed, and only that is fetched again. */
export function useLiveUpdates(): void {
  const queryClient = useQueryClient();

  useEffect(() => {
    let source: EventSource | undefined;
    let reopenTimer: number | undefined;
    let refreshTimer: number | undefined;
    const stale = new Map<string, QueryKey>();

    // Grouping updates turns a burst of webhooks into one request. Data that is being fetched
    // waits its turn, because starting again would cancel that fetch, including "Load more".
    function refreshStale() {
      refreshTimer = undefined;
      for (const [id, queryKey] of stale) {
        if (queryClient.isFetching({ queryKey }) > 0) continue;
        stale.delete(id);
        void queryClient.invalidateQueries({ queryKey });
      }
      if (stale.size > 0) refreshTimer = window.setTimeout(refreshStale, REFRESH_DELAY_MS);
    }

    function markStale(queryKey: QueryKey) {
      stale.set(JSON.stringify(queryKey), queryKey);
      refreshTimer ??= window.setTimeout(refreshStale, REFRESH_DELAY_MS);
    }

    function close() {
      window.clearTimeout(reopenTimer);
      source?.close();
      source = undefined;
    }

    function open() {
      close();
      const opened = new EventSource('/api/stream');
      source = opened;
      // Anything may have changed while there was no stream.
      opened.onopen = () => {
        markStale(['endpoints']);
        markStale(['events']);
      };
      opened.onmessage = ({ data }) => markStale(changedKey(JSON.parse(data) as LiveUpdate));
      // The browser reconnects after a lost connection, but gives up after an error status,
      // such as a proxy's 502 while the server restarts.
      opened.onerror = () => {
        if (opened.readyState !== EventSource.CLOSED) return;
        reopenTimer = window.setTimeout(open, REOPEN_DELAY_MS);
      };
    }

    // Browsers allow about six connections to a site over HTTP/1.1, shared by all tabs, so
    // hidden tabs must not hold one each.
    function followVisibility() {
      if (document.visibilityState === 'hidden') close();
      else open();
    }

    followVisibility();
    document.addEventListener('visibilitychange', followVisibility);
    return () => {
      document.removeEventListener('visibilitychange', followVisibility);
      window.clearTimeout(refreshTimer);
      close();
    };
  }, [queryClient]);
}
