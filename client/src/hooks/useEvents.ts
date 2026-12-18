import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import type { ApiError } from '../api/client';
import { getEvent, listEvents, type EventFilters, type WebhookEvent } from '../api/events';

export function useEvents(endpointId: string, filters: EventFilters) {
  return useInfiniteQuery({
    queryKey: ['endpoints', endpointId, 'events', filters],
    queryFn: ({ pageParam }) => listEvents(endpointId, filters, pageParam),
    initialPageParam: null as string | null,
    getNextPageParam: (lastPage) => lastPage.nextCursor,
  });
}

export function useEvent(id: string) {
  return useQuery<WebhookEvent, ApiError>({
    queryKey: ['events', id],
    queryFn: () => getEvent(id),
    retry: false,
  });
}
