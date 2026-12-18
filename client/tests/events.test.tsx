import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router';
import App from '../src/App';
import { stream } from './helpers/eventSource';
import { nextPollMs } from '../src/hooks/useDeliveries';
import type { Delivery } from '../src/api/deliveries';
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

const delivery = (overrides: Partial<Delivery> = {}): Delivery => ({
  id: 'd1',
  eventId: 'v1',
  targetUrl: 'https://shop.test/hook',
  trigger: 'manual',
  status: 'pending',
  attemptCount: 0,
  nextAttemptAt: '2026-12-18T10:00:00.000Z',
  attempts: [],
  createdAt: '2026-12-18T10:00:00.000Z',
  ...overrides,
});

const attempt = {
  number: 1,
  startedAt: '2026-12-18T10:00:00.000Z',
  durationMs: 12,
  statusCode: 200,
  error: null,
  responsePreview: null,
};

type Options = {
  endpoint?: Partial<typeof ENDPOINT>;
  list?: (params: URLSearchParams) => EventPage | 'error';
  event?: WebhookEvent;
  /** Returned one per request; the last one repeats. */
  deliveries?: Delivery[][];
  replay?: () => Response;
};

function fakeApi({ endpoint, list, event, deliveries = [[]], replay }: Options) {
  const listCalls: URLSearchParams[] = [];
  const replayCalls: unknown[] = [];
  let deliveryCall = 0;
  const json = (status: number, body: unknown) =>
    new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
  const error = (status: number, message: string) =>
    json(status, { error: { code: 'TEST', message } });

  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = new URL(String(input), 'http://app.test');
      if (url.pathname === '/api/auth/me') {
        return json(200, { user: { id: 'u1', email: 'dev@example.com', createdAt: '' } });
      }
      if (url.pathname === '/api/auth/logout') return new Response(null, { status: 204 });
      if (url.pathname === '/api/endpoints/e1') {
        return json(200, { endpoint: { ...ENDPOINT, ...endpoint } });
      }
      if (url.pathname === '/api/endpoints/e1/events') {
        listCalls.push(url.searchParams);
        const page = list?.(url.searchParams) ?? { items: [], nextCursor: null };
        return page === 'error' ? error(503, 'Service temporarily unavailable') : json(200, page);
      }
      if (event && url.pathname === `/api/events/${event.id}/deliveries`) {
        return json(200, { items: deliveries[Math.min(deliveryCall++, deliveries.length - 1)] });
      }
      if (event && url.pathname === `/api/events/${event.id}/replay`) {
        replayCalls.push(JSON.parse(String(init?.body)));
        return replay?.() ?? json(202, { delivery: delivery() });
      }
      if (event && url.pathname === `/api/events/${event.id}`) return json(200, { event });
      return error(404, 'Event not found');
    }),
  );
  return { listCalls, replayCalls };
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

it('leaves the page at once after logging out', async () => {
  fakeApi({ event: details() });
  renderApp('/events/v1');
  fireEvent.click(await screen.findByRole('button', { name: 'Log out' }));
  expect(await screen.findByRole('heading', { name: 'Log in' })).toBeTruthy();
  expect(screen.queryByText('POST webhook')).toBeNull();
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
    expect(document.querySelector('main img')).toBeNull();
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

describe('replay', () => {
  it('sends the replay and shows the result when it arrives', async () => {
    const done = delivery({
      status: 'succeeded',
      attempts: [{ ...attempt, responsePreview: '<b>ok</b>' }],
    });
    const { replayCalls } = fakeApi({ event: details(), deliveries: [[], [delivery()], [done]] });
    renderApp('/events/v1');
    expect(await screen.findByText('Not replayed yet.')).toBeTruthy();

    fireEvent.change(screen.getByLabelText('Target URL'), {
      target: { value: ' https://shop.test/hook ' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Replay' }));

    expect(await screen.findByText('Waiting')).toBeTruthy();
    stream().send({ type: 'delivery.updated', eventId: 'v1' });
    expect(await screen.findByText('Succeeded')).toBeTruthy();
    expect(screen.getByText(/Attempt 1: status 200 \(12 ms\)/)).toBeTruthy();
    expect(screen.getByText('<b>ok</b>')).toBeTruthy(); // the response is text, not HTML
    expect(replayCalls).toEqual([{ targetUrl: 'https://shop.test/hook' }]);
  });

  it('says which deliveries were forwarded automatically', async () => {
    const forwarded = delivery({ id: 'd2', trigger: 'auto', status: 'succeeded' });
    const replayed = delivery({ status: 'succeeded' });
    fakeApi({ event: details(), deliveries: [[forwarded, replayed]] });
    renderApp('/events/v1');
    expect(await screen.findAllByText('Succeeded')).toHaveLength(2);
    expect(screen.getAllByText('Forwarded automatically')).toHaveLength(1);
  });

  it('shows why a replay failed', async () => {
    const failed = delivery({
      status: 'failed',
      attempts: [{ ...attempt, statusCode: null, error: 'The target refused the connection' }],
    });
    fakeApi({ event: details(), deliveries: [[failed]] });
    renderApp('/events/v1');
    expect(await screen.findByText('Failed')).toBeTruthy();
    expect(screen.getByText(/Attempt 1: The target refused the connection/)).toBeTruthy();
  });

  it.each([
    ['', 'Enter the URL to send this webhook to.'],
    ['shop.test', 'Enter a full URL starting with http:// or https://.'],
    ['ftp://shop.test', 'Only http:// and https:// URLs are allowed.'],
  ])('does not send for the target "%s"', async (value, message) => {
    const { replayCalls } = fakeApi({ event: details() });
    renderApp('/events/v1');
    fireEvent.change(await screen.findByLabelText('Target URL'), { target: { value } });
    fireEvent.click(screen.getByRole('button', { name: 'Replay' }));
    expect(await screen.findByText(message)).toBeTruthy();
    expect(replayCalls).toEqual([]);
  });

  it('shows each attempt and when the next one is due', async () => {
    const nextAttemptAt = '2026-12-18T10:00:30.000Z';
    const retrying = delivery({
      attemptCount: 2,
      nextAttemptAt,
      attempts: [
        { ...attempt, statusCode: 500 },
        { ...attempt, number: 2, statusCode: 503 },
      ],
    });
    fakeApi({ event: details(), deliveries: [[retrying]] });
    renderApp('/events/v1');
    expect(await screen.findByText('Retrying')).toBeTruthy();
    expect(screen.getByText(/Attempt 1: status 500/)).toBeTruthy();
    expect(screen.getByText(/Attempt 2: status 503/)).toBeTruthy();
    const note = screen.getByText(/Attempt 3 of 5 is due at/);
    expect(note.querySelector('time')!.getAttribute('dateTime')).toBe(nextAttemptAt);
    expect(screen.queryByText(/interrupted/)).toBeNull();
  });

  it('says when a crash interrupted an attempt, but not while one is being sent', async () => {
    const crashed = delivery({ id: 'a', status: 'failed', attemptCount: 5, attempts: [attempt] });
    const sending = delivery({ id: 'b', status: 'processing', attemptCount: 1 });
    fakeApi({ event: details(), deliveries: [[crashed, sending]] });
    renderApp('/events/v1');
    expect(await screen.findByText(/4 attempts were interrupted/)).toBeTruthy();
    expect(screen.getAllByText(/interrupted/)).toHaveLength(1);
  });

  it('keeps checking slowly until everything is finished', () => {
    const done = delivery({ status: 'succeeded' });
    expect(nextPollMs([])).toBe(false);
    expect(nextPollMs([done, delivery({ status: 'failed' })])).toBe(false);
    expect(nextPollMs([done, delivery({ status: 'processing' })])).toBe(10_000);
    expect(nextPollMs([done, delivery({ status: 'pending' })])).toBe(10_000);
  });

  it('shows an error from the server', async () => {
    const replay = () =>
      new Response(JSON.stringify({ error: { code: 'RATE_LIMITED', message: 'Too many' } }), {
        status: 429,
      });
    fakeApi({ event: details(), replay });
    renderApp('/events/v1');
    fireEvent.change(await screen.findByLabelText('Target URL'), {
      target: { value: 'https://shop.test' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Replay' }));
    expect((await screen.findByRole('alert')).textContent).toBe('Too many');
  });
});
