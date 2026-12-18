import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ApiError } from '../api/client';
import {
  createEndpoint,
  deleteEndpoint,
  getEndpoint,
  listEndpoints,
  updateEndpoint,
  type Endpoint,
  type EndpointChanges,
} from '../api/endpoints';

const LIST_KEY = ['endpoints'] as const;
const endpointKey = (id: string) => ['endpoints', id] as const;

export function useEndpoints() {
  return useQuery<Endpoint[], ApiError>({ queryKey: LIST_KEY, queryFn: listEndpoints });
}

export function useEndpoint(id: string) {
  return useQuery<Endpoint, ApiError>({
    queryKey: endpointKey(id),
    queryFn: () => getEndpoint(id),
    retry: false,
  });
}

export function useCreateEndpoint() {
  const queryClient = useQueryClient();
  return useMutation<Endpoint, ApiError, { name: string }>({
    mutationFn: createEndpoint,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: LIST_KEY, exact: true }),
  });
}

export function useUpdateEndpoint(id: string) {
  const queryClient = useQueryClient();
  return useMutation<Endpoint, ApiError, EndpointChanges>({
    mutationFn: (changes) => updateEndpoint(id, changes),
    onSuccess: (endpoint) => {
      queryClient.setQueryData(endpointKey(id), endpoint);
      return queryClient.invalidateQueries({ queryKey: LIST_KEY, exact: true });
    },
  });
}

export function useDeleteEndpoint(id: string) {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError>({
    mutationFn: () => deleteEndpoint(id),
    onSuccess: () => {
      queryClient.removeQueries({ queryKey: endpointKey(id) });
      // Its webhooks were deleted too.
      queryClient.removeQueries({ queryKey: ['events'] });
      return queryClient.invalidateQueries({ queryKey: LIST_KEY, exact: true });
    },
  });
}
