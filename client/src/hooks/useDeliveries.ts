import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ApiError } from '../api/client';
import { listDeliveries, replayEvent, type Delivery } from '../api/deliveries';

const FALLBACK_POLL_MS = 10_000;
const deliveriesKey = (eventId: string) => ['events', eventId, 'deliveries'] as const;

/**
 * Live updates normally bring each change. This slow check covers the ones they cannot, such as
 * when something blocks the stream. It stops once everything is finished.
 */
export function nextPollMs(deliveries: Delivery[]): number | false {
  const unfinished = deliveries.some(
    ({ status }) => status === 'pending' || status === 'processing',
  );
  return unfinished ? FALLBACK_POLL_MS : false;
}

export function useDeliveries(eventId: string) {
  return useQuery<Delivery[], ApiError>({
    queryKey: deliveriesKey(eventId),
    queryFn: () => listDeliveries(eventId),
    refetchInterval: ({ state }) => nextPollMs(state.data ?? []),
  });
}

export function useReplayEvent(eventId: string) {
  const queryClient = useQueryClient();
  return useMutation<Delivery, ApiError, string>({
    mutationFn: (targetUrl) => replayEvent(eventId, targetUrl),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: deliveriesKey(eventId) }),
  });
}
