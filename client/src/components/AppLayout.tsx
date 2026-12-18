import { Link, Outlet } from 'react-router';
import { useCurrentUser, useLogout } from '../hooks/useAuth';
import { useLiveUpdates } from '../hooks/useLiveUpdates';

export default function AppLayout() {
  const { data: user } = useCurrentUser();
  const logout = useLogout();
  useLiveUpdates();

  return (
    <div className="page">
      <header className="topbar">
        <Link to="/" className="brand">
          HookReplay
        </Link>
        <div className="topbar-user">
          <span>
            Signed in as <strong>{user?.email}</strong>
          </span>
          <button type="button" onClick={() => logout.mutate()} disabled={logout.isPending}>
            {logout.isPending ? 'Logging out…' : 'Log out'}
          </button>
        </div>
      </header>
      {logout.error && (
        <p className="form-error" role="alert">
          Could not log out: {logout.error.message}
        </p>
      )}
      <main>
        <Outlet />
      </main>
    </div>
  );
}
