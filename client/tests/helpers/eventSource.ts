import { beforeEach, vi } from 'vitest';

/** jsdom has no EventSource. This one is controlled by the test and never connects. */
export class FakeEventSource {
  static readonly CLOSED = 2;
  static opened: FakeEventSource[] = [];

  readyState = 0;
  onopen: (() => void) | null = null;
  onmessage: ((event: { data: string }) => void) | null = null;
  onerror: (() => void) | null = null;

  constructor(readonly url: string) {
    FakeEventSource.opened.push(this);
  }
  connect() {
    this.readyState = 1;
    this.onopen?.();
  }
  send(update: object) {
    this.onmessage?.({ data: JSON.stringify(update) });
  }
  fail(readyState: 0 | 2) {
    this.readyState = readyState;
    this.onerror?.();
  }
  close() {
    this.readyState = FakeEventSource.CLOSED;
  }
}

/** The page's newest stream. */
export function stream(): FakeEventSource {
  const latest = FakeEventSource.opened.at(-1);
  if (!latest) throw new Error('The page has not opened a stream');
  return latest;
}

beforeEach(() => {
  FakeEventSource.opened = [];
  vi.stubGlobal('EventSource', FakeEventSource);
});
