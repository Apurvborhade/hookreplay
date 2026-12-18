import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import { act, cleanup, render } from '@testing-library/react';
import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query';
import { useLiveUpdates } from '../src/hooks/useLiveUpdates';
import { FakeEventSource, stream } from './helpers/eventSource';

const created = (endpointId: string) => ({ type: 'event.created', endpointId, eventId: 'v9' });
const updated = (eventId: string) => ({ type: 'delivery.updated', endpointId: 'e1', eventId });

let fetchEvents: Mock<() => Promise<unknown[]>>;
let fetchDeliveries: Mock<() => Promise<unknown[]>>;

function Page() {
  useLiveUpdates();
  useQuery({ queryKey: ['endpoints', 'e1', 'events', {}], queryFn: () => fetchEvents() });
  useQuery({ queryKey: ['events', 'v1', 'deliveries'], queryFn: () => fetchDeliveries() });
  return null;
}

const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

async function renderPage() {
  const view = render(
    <QueryClientProvider client={new QueryClient()}>
      <Page />
    </QueryClientProvider>,
  );
  await wait(0);
  fetchEvents.mockClear();
  fetchDeliveries.mockClear();
  return view;
}

function setVisibility(value: 'visible' | 'hidden') {
  vi.spyOn(document, 'visibilityState', 'get').mockReturnValue(value);
  act(() => void document.dispatchEvent(new Event('visibilitychange')));
}

beforeEach(() => {
  vi.useFakeTimers();
  fetchEvents = vi.fn(async () => []);
  fetchDeliveries = vi.fn(async () => []);
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('refreshing', () => {
  it('fetches only what changed', async () => {
    await renderPage();
    stream().send(created('e1'));
    await wait(300);
    expect(fetchEvents).toHaveBeenCalledTimes(1);
    expect(fetchDeliveries).not.toHaveBeenCalled();

    stream().send(updated('v1'));
    await wait(300);
    expect(fetchEvents).toHaveBeenCalledTimes(1);
    expect(fetchDeliveries).toHaveBeenCalledTimes(1);
  });

  it('ignores changes to things that are not on screen', async () => {
    await renderPage();
    stream().send(created('e2'));
    stream().send(updated('v2'));
    await wait(1000);
    expect(fetchEvents).not.toHaveBeenCalled();
    expect(fetchDeliveries).not.toHaveBeenCalled();
  });

  it('turns a burst of updates into one request', async () => {
    await renderPage();
    for (let i = 0; i < 50; i++) stream().send(created('e1'));
    await wait(1000);
    expect(fetchEvents).toHaveBeenCalledTimes(1);
  });

  it('waits for a fetch in progress, then fetches again', async () => {
    await renderPage();
    let finish!: (value: unknown[]) => void;
    fetchEvents.mockImplementationOnce(() => new Promise((resolve) => (finish = resolve)));
    stream().send(created('e1'));
    await wait(300);
    stream().send(created('e1'));
    await wait(2000);
    expect(fetchEvents).toHaveBeenCalledTimes(1);

    finish([]);
    await wait(300);
    expect(fetchEvents).toHaveBeenCalledTimes(2);
  });
});

describe('the connection', () => {
  it('fetches everything again after connecting, in case something was missed', async () => {
    await renderPage();
    stream().connect();
    await wait(300);
    expect(fetchEvents).toHaveBeenCalledTimes(1);
    expect(fetchDeliveries).toHaveBeenCalledTimes(1);
  });

  it('opens a new stream when the browser has given up, but not before', async () => {
    await renderPage();
    stream().fail(0); // the browser is reconnecting by itself
    await wait(10_000);
    expect(FakeEventSource.opened).toHaveLength(1);

    stream().fail(2);
    await wait(5_000);
    expect(FakeEventSource.opened).toHaveLength(2);
  });

  it('is closed while the tab is hidden', async () => {
    await renderPage();
    const first = stream();
    setVisibility('hidden');
    expect(first.readyState).toBe(FakeEventSource.CLOSED);
    await wait(60_000);
    expect(FakeEventSource.opened).toHaveLength(1);

    setVisibility('visible');
    expect(FakeEventSource.opened).toHaveLength(2);
  });

  it('is closed for good when the user leaves, even while waiting to reopen', async () => {
    const { unmount } = await renderPage();
    stream().fail(2);
    unmount();
    await wait(60_000);
    expect(FakeEventSource.opened).toHaveLength(1);
    expect(stream().readyState).toBe(FakeEventSource.CLOSED);
  });
});
