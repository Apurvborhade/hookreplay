import type { ReactNode } from 'react';
import { Navigate } from 'react-router';
import { useCurrentUser } from '../hooks/useAuth';

function SessionCheck({ children }: { children: (signedIn: boolean) => ReactNode }) {
  const { data: user, isPending, error } = useCurrentUser();

  if (isPending) {
    return (
      <main className="page">
        <p role="status">Loading…</p>
      </main>
    );
  }
  if (error) {
    return (
      <main className="page">
        <p className="form-error" role="alert">
          Could not check your login: {error.message}
        </p>
      </main>
    );
  }
  return children(user !== null);
}

export function RequireAuth({ children }: { children: ReactNode }) {
  return (
    <SessionCheck>
      {(signedIn) => (signedIn ? children : <Navigate to="/login" replace />)}
    </SessionCheck>
  );
}

export function GuestOnly({ children }: { children: ReactNode }) {
  return (
    <SessionCheck>{(signedIn) => (signedIn ? <Navigate to="/" replace /> : children)}</SessionCheck>
  );
}
