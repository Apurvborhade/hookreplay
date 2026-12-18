import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router';
import App from '../src/App';
import type { Endpoint } from '../src/api/endpoints';

const USER = { id: 'u1', email: 'dev@example.com', createdAt: '2026-12-18T10:00:00.000Z' };

function makeEndpoint(overrides: Partial<Endpoint> = {}): Endpoint {
  const id = overrides.id ?? 'e1';
  const token = `token-${id}`;
  return {
    id,
    name: 'Payments',
    token,
    url: `https://hooks.test/hooks/${token}`,
    isActive: true,
    autoForward: false,
    forwardUrl: null,
    createdAt: '2026-12-18T10:00:00.000Z',
    updatedAt: '2026-12-18T10:00:00.000Z',
    ...overrides,
  };
}

type Call = { method: string; path: string; body: unknown };

/** A small in-memory stand-in for the API, so screens are tested against realistic responses. */
function fakeApi(initial: Endpoint[] = []) {
  let endpoints = [...initial];
  let nextId = 100;
  const calls: Call[] = [];

  const json = (status: number, body?: unknown) =>
    new Response(body === undefined ? null : JSON.stringify(body), {
      status,
      headers: { 'Content-Type': 'application/json' },
    });
  const notFound = () => json(404, { error: { code: 'NOT_FOUND', message: 'Endpoint not found' } });

  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const path = String(input);
      const method = init?.method ?? 'GET';
      const body: unknown = init?.body ? JSON.parse(String(init.body)) : undefined;
      calls.push({ method, path, body });

      if (path === '/api/auth/me') return json(200, { user: USER });
      if (path === '/api/health') return json(200, { status: 'ok', db: 'up' });
      if (path === '/api/endpoints' && method === 'GET') return json(200, { items: endpoints });
      if (path === '/api/endpoints' && method === 'POST') {
        const created = makeEndpoint({ id: `e${nextId++}`, ...(body as object) });
        endpoints = [created, ...endpoints];
        return json(201, { endpoint: created });
      }

      if (/\/events(\?|$)/.test(path)) return json(200, { items: [], nextCursor: null });

      const id = path.match(/^\/api\/endpoints\/([^/]+)$/)?.[1];
      const existing = endpoints.find((e) => e.id === id);
      if (!existing) return notFound();
      if (method === 'GET') return json(200, { endpoint: existing });
      if (method === 'PATCH') {
        const updated = { ...existing, ...(body as object) };
        endpoints = endpoints.map((e) => (e.id === id ? updated : e));
        return json(200, { endpoint: updated });
      }
      if (method === 'DELETE') {
        endpoints = endpoints.filter((e) => e.id !== id);
        return json(204);
      }
      return notFound();
    }),
  );

  return {
    calls,
    callsTo: (method: string, pathPrefix: string) =>
      calls.filter((c) => c.method === method && c.path.startsWith(pathPrefix)),
  };
}

function renderApp(path: string) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[path]}>
        <App />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('endpoints list', () => {
  it('shows the empty state', async () => {
    fakeApi([]);
    renderApp('/');
    expect(await screen.findByText(/No endpoints yet/)).toBeTruthy();
  });

  it('shows each endpoint with its name, URL and status in text', async () => {
    fakeApi([
      makeEndpoint({ id: 'e1', name: 'Payments' }),
      makeEndpoint({ id: 'e2', name: 'GitHub', isActive: false }),
    ]);
    renderApp('/');

    expect(await screen.findByRole('link', { name: 'Payments' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'GitHub' })).toBeTruthy();
    expect(screen.getByText('Active')).toBeTruthy();
    expect(screen.getByText('Paused')).toBeTruthy();
    const url = screen.getByLabelText('Webhook URL for Payments') as HTMLInputElement;
    expect(url.value).toBe('https://hooks.test/hooks/token-e1');
  });

  it('creates an endpoint and shows it in the list', async () => {
    const api = fakeApi([]);
    renderApp('/');

    fireEvent.change(await screen.findByLabelText('Name'), { target: { value: '  Orders ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create endpoint' }));

    expect(await screen.findByRole('link', { name: 'Orders' })).toBeTruthy();
    expect(api.callsTo('POST', '/api/endpoints')[0]?.body).toEqual({ name: 'Orders' });
  });

  it('shows a message for an empty name and sends nothing', async () => {
    const api = fakeApi([]);
    renderApp('/');

    fireEvent.click(await screen.findByRole('button', { name: 'Create endpoint' }));

    expect(await screen.findByText('Enter a name.')).toBeTruthy();
    expect(api.callsTo('POST', '/api/endpoints')).toHaveLength(0);
  });

  it('copies the URL and announces it', async () => {
    fakeApi([makeEndpoint()]);
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    renderApp('/');

    fireEvent.click(await screen.findByRole('button', { name: 'Copy URL' }));

    expect(await screen.findByText('Copied')).toBeTruthy();
    expect(writeText).toHaveBeenCalledWith('https://hooks.test/hooks/token-e1');
  });
});

describe('endpoint details', () => {
  it('does not delete when the confirmation is cancelled', async () => {
    const api = fakeApi([makeEndpoint()]);
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    renderApp('/endpoints/e1');

    fireEvent.click(await screen.findByRole('button', { name: 'Delete endpoint' }));

    expect(confirm).toHaveBeenCalledWith(expect.stringContaining('Payments'));
    expect(api.callsTo('DELETE', '/api/endpoints')).toHaveLength(0);
  });

  it('deletes after confirmation and returns to the list', async () => {
    const api = fakeApi([makeEndpoint()]);
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    renderApp('/endpoints/e1');

    fireEvent.click(await screen.findByRole('button', { name: 'Delete endpoint' }));

    expect(await screen.findByRole('heading', { name: 'Endpoints' })).toBeTruthy();
    expect(api.callsTo('DELETE', '/api/endpoints/e1')).toHaveLength(1);
    expect(await screen.findByText(/No endpoints yet/)).toBeTruthy();
  });

  it('pauses the endpoint and shows "Paused"', async () => {
    const api = fakeApi([makeEndpoint()]);
    renderApp('/endpoints/e1');

    fireEvent.click(await screen.findByRole('button', { name: 'Pause endpoint' }));

    expect(await screen.findByRole('button', { name: 'Resume endpoint' })).toBeTruthy();
    expect(screen.getByText('Paused')).toBeTruthy();
    expect(api.callsTo('PATCH', '/api/endpoints/e1')[0]?.body).toEqual({ isActive: false });
  });

  it('renames the endpoint', async () => {
    const api = fakeApi([makeEndpoint()]);
    renderApp('/endpoints/e1');

    fireEvent.change(await screen.findByLabelText('Name'), { target: { value: 'Orders' } });
    fireEvent.click(screen.getByRole('button', { name: 'Rename' }));

    expect(await screen.findByRole('heading', { name: 'Orders' })).toBeTruthy();
    expect(api.callsTo('PATCH', '/api/endpoints/e1')[0]?.body).toEqual({ name: 'Orders' });
  });

  it.each([
    ['ftp://example.com/hook', 'Only http:// and https:// URLs are allowed.'],
    ['https://user:pass@example.com/hook', 'Remove the username or password from the URL.'],
    ['not a url', 'Enter a full URL starting with http:// or https://.'],
  ])('rejects forward URL %s without calling the API', async (value, message) => {
    const api = fakeApi([makeEndpoint()]);
    renderApp('/endpoints/e1');

    fireEvent.change(await screen.findByLabelText('Forward URL'), { target: { value } });
    fireEvent.click(screen.getByRole('button', { name: 'Save forwarding' }));

    expect(await screen.findByText(message)).toBeTruthy();
    expect(api.callsTo('PATCH', '/api/endpoints')).toHaveLength(0);
  });

  it('saves a valid forward URL with auto-forward on', async () => {
    const api = fakeApi([makeEndpoint()]);
    renderApp('/endpoints/e1');

    fireEvent.click(await screen.findByLabelText('Forward new webhooks automatically'));
    fireEvent.change(screen.getByLabelText('Forward URL'), {
      target: { value: 'https://shop.example.com/webhooks' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save forwarding' }));

    await waitFor(() =>
      expect(api.callsTo('PATCH', '/api/endpoints/e1')[0]?.body).toEqual({
        autoForward: true,
        forwardUrl: 'https://shop.example.com/webhooks',
      }),
    );
  });

  it('shows "Endpoint not found" for an unknown id', async () => {
    fakeApi([]);
    renderApp('/endpoints/missing');
    expect(await screen.findByRole('heading', { name: 'Endpoint not found' })).toBeTruthy();
  });
});
