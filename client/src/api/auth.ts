import { ApiError, apiFetch } from './client';

export type User = {
  id: string;
  email: string;
  createdAt: string;
};

export type Credentials = {
  email: string;
  password: string;
};

type UserResponse = { user: User };

/** The signed-in user, or null when there is no valid login cookie. */
export async function getMe(): Promise<User | null> {
  try {
    return (await apiFetch<UserResponse>('/api/auth/me')).user;
  } catch (err) {
    if (err instanceof ApiError && err.status === 401) return null;
    throw err;
  }
}

export async function login(credentials: Credentials): Promise<User> {
  return (await apiFetch<UserResponse>('/api/auth/login', { method: 'POST', json: credentials }))
    .user;
}

export async function register(credentials: Credentials): Promise<User> {
  return (await apiFetch<UserResponse>('/api/auth/register', { method: 'POST', json: credentials }))
    .user;
}

export async function logout(): Promise<void> {
  await apiFetch<null>('/api/auth/logout', { method: 'POST' });
}
