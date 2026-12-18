import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router';
import App from '../src/App';
import type { EventPage, EventSummary, WebhookEvent } from '../src/api/events';

const ENDPOINT = {
  id: 'e1',
  name: 'Payments',
  token: 'tok',
  url: 'https://hooks.test/hooks/tok',
  isActive: true,
  autoForward: false,
  forwardUrl: null,
  createdAt: '2026-12-18T10:00:00.000Z',
  updatedAt: '2026-12-18T10:00:00.000Z',
};

const summary = (id: string, overrides: Partial<EventSummary> = {}): EventSummary => ({
  id,
  method: 'POST',
  contentType: 'application/json',
  size: 12,
  receivedAt: '2026-12-18T10:00:00.000Z',
  ...overrides,
});

const details = (overrides: Partial<WebhookEvent> = {}): WebhookEvent => ({
  ...summary('v1'),
  endpointId: 'e1',
  query: '',
  headers: [],
  bodyBase64: 'eA==',
  bodyText: 'x',
  expiresAt: '2026-12-25T10:00:00.000Z',
  ...overrides,
});

type Options = {
  endpoint?: Partial<typeof ENDPOINT>;
  list?: (params: URLSearchParams) => EventPage | 'error';
  event?: WebhookEvent;
};

function fakeApi({ endpoint, list, event }: Options) {
  const listCalls: URLSearchParams[] = [];
  const json = (status: number, body: unknown) =>
    new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
  const error = (status: number, message: string) =>
    json(status, { error: { code: 'TEST', message } });

  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL) => {
      const url = new URL(String(input), 'http://app.test');
      if (url.pathname === '/api/auth/me') {
        return json(200, { user: { id: 'u1', email: 'dev@example.com', createdAt: '' } });
      }
      if (url.pathname === '/api/endpoints/e1') {
        return json(200, { endpoint: { ...ENDPOINT, ...endpoint } });
      }
      if (url.pathname === '/api/endpoints/e1/events') {
        listCalls.push(url.searchParams);
        const page = list?.(url.searchParams) ?? { items: [], nextCursor: null };
        return page === 'error' ? error(503, 'Service temporarily unavailable') : json(200, page);
      }
      if (event && url.pathname === `/api/events/${event.id}`) return json(200, { event });
      return error(404, 'Event not found');
    }),
  );
  return { listCalls };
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
});

describe('event list', () => {
  it('shows a ready-to-copy curl command when there are no webhooks', async () => {
    fakeApi({});
    renderApp('/endpoints/e1');
    expect(
      await screen.findByText(/curl -X POST "https:\/\/hooks\.test\/hooks\/tok"/),
    ).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Copy command' })).toBeTruthy();
  });

  it('tells the user to resume a paused endpoint instead of showing curl', async () => {
    fakeApi({ endpoint: { isActive: false } });
    renderApp('/endpoints/e1');
    expect(await screen.findByText(/This endpoint is paused, so resume it/)).toBeTruthy();
    expect(screen.queryByText(/curl/)).toBeNull();
  });

  it('links each webhook to its details', async () => {
    fakeApi({ list: () => ({ items: [summary('v1', { size: 2048 })], nextCursor: null }) });
    renderApp('/endpoints/e1');
    const link = await screen.findByRole('link', { name: /POST.*application\/json · 2\.0 KB/ });
    expect(link.getAttribute('href')).toBe('/events/v1');
  });

  it('loads the next page with the cursor and keeps the first page', async () => {
    const { listCalls } = fakeApi({
      list: (params) =>
        params.get('cursor') === 'next'
          ? { items: [summary('v2', { method: 'PUT' })], nextCursor: null }
          : { items: [summary('v1')], nextCursor: 'next' },
    });
    renderApp('/endpoints/e1');
    fireEvent.click(await screen.findByRole('button', { name: 'Load more' }));

    expect(await screen.findByRole('link', { name: /PUT/ })).toBeTruthy();
    expect(screen.getByRole('link', { name: /POST/ })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Load more' })).toBeNull();
    expect(listCalls.map((p) => p.get('cursor'))).toEqual([null, 'next']);
  });

  it('filters by method and by whole local days, then clears', async () => {
    const { listCalls } = fakeApi({});
    renderApp('/endpoints/e1');
    fireEvent.change(await screen.findByLabelText('Method'), { target: { value: 'PUT' } });
    fireEvent.change(screen.getByLabelText('From'), { target: { value: '2026-12-17' } });
    fireEvent.change(screen.getByLabelText('To'), { target: { value: '2026-12-18' } });

    expect(await screen.findByText('No webhooks match these filters.')).toBeTruthy();
    await waitFor(() =>
      expect(Object.fromEntries(listCalls.at(-1)!)).toEqual({
        method: 'PUT',
        from: new Date(2026, 11, 17, 0, 0, 0, 0).toISOString(),
        to: new Date(2026, 11, 18, 23, 59, 59, 999).toISOString(),
      }),
    );

    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(await screen.findByText(/No webhooks yet/)).toBeTruthy();
  });

  it('ignores an invalid date in the address bar', async () => {
    const { listCalls } = fakeApi({});
    renderApp('/endpoints/e1?from=nonsense');
    expect(await screen.findByText('No webhooks match these filters.')).toBeTruthy();
    expect(listCalls[0]!.has('from')).toBe(false);
  });

  it('keeps the webhooks on screen when a refresh fails', async () => {
    let failing = false;
    fakeApi({
      list: () => (failing ? 'error' : { items: [summary('v1')], nextCursor: null }),
    });
    renderApp('/endpoints/e1');
    await screen.findByRole('link', { name: /POST/ });
    failing = true;
    fireEvent.click(screen.getByRole('button', { name: 'Refresh' }));

    expect((await screen.findByRole('alert')).textContent).toMatch(/Could not load webhooks/);
    expect(screen.getByRole('link', { name: /POST/ })).toBeTruthy();
  });
});

describe('event details', () => {
  it('shows the body exactly as sent, and formats JSON only when asked', async () => {
    const bodyText = '{ "b":1.0,  "a":2 }';
    fakeApi({ event: details({ bodyText, size: bodyText.length }) });
    renderApp('/events/v1');

    const body = await screen.findByLabelText('Body', { selector: 'pre' });
    expect(body.textContent).toBe(bodyText);
    fireEvent.click(screen.getByLabelText('Format JSON for reading'));
    expect(body.textContent).toBe('{\n  "b": 1,\n  "a": 2\n}');
  });

  it('shows HTML in a body as text and never renders it', async () => {
    const bodyText = '<img src=x onerror="alert(1)">';
    fakeApi({ event: details({ bodyText, size: bodyText.length }) });
    renderApp('/events/v1');
    expect((await screen.findByLabelText('Body', { selector: 'pre' })).textContent).toBe(bodyText);
    expect(document.querySelector('img')).toBeNull();
  });

  it('shows a binary body as Base64', async () => {
    fakeApi({ event: details({ bodyText: null, bodyBase64: '/9j/', size: 3 }) });
    renderApp('/events/v1');
    expect((await screen.findByLabelText('Body as Base64')).textContent).toBe('/9j/');
  });

  it('shows an empty body, the query and repeated headers', async () => {
    const headers = [
      { name: 'X-Trace', value: 'one' },
      { name: 'X-Trace', value: 'two' },
    ];
    fakeApi({ event: details({ size: 0, bodyText: '', bodyBase64: '', query: 'a=1', headers }) });
    renderApp('/events/v1');
    expect(await screen.findByText('This webhook had no body.')).toBeTruthy();
    expect(screen.getByText('a=1')).toBeTruthy();
    expect(screen.getAllByRole('rowheader', { name: 'X-Trace' })).toHaveLength(2);
  });

  it('explains a missing webhook', async () => {
    fakeApi({});
    renderApp('/events/gone');
    expect(await screen.findByRole('heading', { name: 'Webhook not found' })).toBeTruthy();
  });
});
