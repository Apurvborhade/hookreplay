import { apiFetch } from './client';

export type Endpoint = {
  id: string;
  name: string;
  token: string;
  url: string;
  isActive: boolean;
  autoForward: boolean;
  forwardUrl: string | null;
  createdAt: string;
  updatedAt: string;
};

export type EndpointChanges = Partial<
  Pick<Endpoint, 'name' | 'isActive' | 'autoForward' | 'forwardUrl'>
>;

type EndpointResponse = { endpoint: Endpoint };

export async function listEndpoints(): Promise<Endpoint[]> {
  return (await apiFetch<{ items: Endpoint[] }>('/api/endpoints')).items;
}

export async function getEndpoint(id: string): Promise<Endpoint> {
  return (await apiFetch<EndpointResponse>(`/api/endpoints/${encodeURIComponent(id)}`)).endpoint;
}

export async function createEndpoint(input: { name: string }): Promise<Endpoint> {
  return (await apiFetch<EndpointResponse>('/api/endpoints', { method: 'POST', json: input }))
    .endpoint;
}

export async function updateEndpoint(id: string, changes: EndpointChanges): Promise<Endpoint> {
  return (
    await apiFetch<EndpointResponse>(`/api/endpoints/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      json: changes,
    })
  ).endpoint;
}

export async function deleteEndpoint(id: string): Promise<void> {
  await apiFetch<null>(`/api/endpoints/${encodeURIComponent(id)}`, { method: 'DELETE' });
}
