import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ApiError } from '../api/client';
import { listDeliveries, replayEvent, type Delivery } from '../api/deliveries';

const POLL_MIN_MS = 1000;
const POLL_MAX_MS = 10_000;
const deliveriesKey = (eventId: string) => ['events', eventId, 'deliveries'] as const;

/**
 * How long to wait before checking again, or false when everything is finished. Checks every
 * second while something is being sent, and less often while a retry is minutes away.
 */
export function nextPollMs(deliveries: Delivery[], now = Date.now()): number | false {
  const waits = deliveries.flatMap(({ status, nextAttemptAt }) => {
    if (status === 'processing') return [POLL_MIN_MS];
    if (status !== 'pending') return [];
    return [nextAttemptAt ? Date.parse(nextAttemptAt) - now : POLL_MIN_MS];
  });
  if (waits.length === 0) return false;
  return Math.min(Math.max(Math.min(...waits), POLL_MIN_MS), POLL_MAX_MS);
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
