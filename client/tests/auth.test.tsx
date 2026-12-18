import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router';
import App from '../src/App';

type MockResponse = { status: number; body?: unknown };

const USER = { id: 'u1', email: 'dev@example.com', createdAt: '2026-12-18T10:00:00.000Z' };
const HEALTH_OK: MockResponse = { status: 200, body: { status: 'ok', db: 'up' } };
const NOT_LOGGED_IN: MockResponse = {
  status: 401,
  body: { error: { code: 'UNAUTHENTICATED', message: 'Not logged in' } },
};

function mockApi(routes: Record<string, MockResponse>) {
  const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
    const route = routes[String(input)] ?? { status: 404 };
    const body = route.body === undefined ? null : JSON.stringify(route.body);
    return new Response(body, {
      status: route.status,
      headers: { 'Content-Type': 'application/json' },
    });
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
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

describe('auth screens', () => {
  it('stays signed in after a page refresh: the cookie session restores the signed-in page', async () => {
    // A refresh starts the app from scratch; only the cookie (here, /me) knows who is signed in.
    mockApi({ '/api/auth/me': { status: 200, body: { user: USER } }, '/api/health': HEALTH_OK });
    renderApp('/');

    expect(await screen.findByText(/Signed in as/)).toBeTruthy();
    expect(screen.getByText(USER.email)).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Log in' })).toBeNull();
  });

  it('sends a visitor without a session to the login page', async () => {
    mockApi({ '/api/auth/me': NOT_LOGGED_IN });
    renderApp('/');

    expect(await screen.findByRole('heading', { name: 'Log in' })).toBeTruthy();
  });

  it('shows a validation message for a short password and does not call the API', async () => {
    const fetchMock = mockApi({ '/api/auth/me': NOT_LOGGED_IN });
    renderApp('/register');

    fireEvent.change(await screen.findByLabelText('Email'), {
      target: { value: 'dev@example.com' },
    });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: '1234567' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create account' }));

    expect(await screen.findByText('Use at least 8 characters.')).toBeTruthy();
    expect(fetchMock).not.toHaveBeenCalledWith('/api/auth/register', expect.anything());
  });

  it('logs in and shows the signed-in page', async () => {
    mockApi({
      '/api/auth/me': NOT_LOGGED_IN,
      '/api/auth/login': { status: 200, body: { user: USER } },
      '/api/health': HEALTH_OK,
    });
    renderApp('/login');

    fireEvent.change(await screen.findByLabelText('Email'), { target: { value: USER.email } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'secret password' } });
    fireEvent.click(screen.getByRole('button', { name: 'Log in' }));

    expect(await screen.findByText(/Signed in as/)).toBeTruthy();
  });

  it('shows the server error for wrong credentials', async () => {
    mockApi({
      '/api/auth/me': NOT_LOGGED_IN,
      '/api/auth/login': {
        status: 401,
        body: { error: { code: 'INVALID_CREDENTIALS', message: 'Invalid email or password' } },
      },
    });
    renderApp('/login');

    fireEvent.change(await screen.findByLabelText('Email'), { target: { value: USER.email } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'wrong password' } });
    fireEvent.click(screen.getByRole('button', { name: 'Log in' }));

    expect((await screen.findByRole('alert')).textContent).toBe('Invalid email or password');
  });
});
