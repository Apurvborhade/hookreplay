import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ApiError } from '../api/client';
import { listDeliveries, replayEvent, type Delivery } from '../api/deliveries';

const POLL_MS = 1000;
const deliveriesKey = (eventId: string) => ['events', eventId, 'deliveries'] as const;

const isUnfinished = ({ status }: Delivery) => status === 'pending' || status === 'processing';

export function useDeliveries(eventId: string) {
  return useQuery<Delivery[], ApiError>({
    queryKey: deliveriesKey(eventId),
    queryFn: () => listDeliveries(eventId),
    // Checks for the result only while something is still being sent.
    refetchInterval: ({ state }) => (state.data?.some(isUnfinished) ? POLL_MS : false),
  });
}

export function useReplayEvent(eventId: string) {
  const queryClient = useQueryClient();
  return useMutation<Delivery, ApiError, string>({
    mutationFn: (targetUrl) => replayEvent(eventId, targetUrl),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: deliveriesKey(eventId) }),
  });
}
