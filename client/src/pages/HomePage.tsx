import HealthStatus from '../components/HealthStatus';
import { useCurrentUser, useLogout } from '../hooks/useAuth';

export default function HomePage() {
  const { data: user } = useCurrentUser();
  const logout = useLogout();

  return (
    <main className="page">
      <header className="topbar">
        <h1>HookReplay</h1>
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
      <p>Your endpoints will appear here.</p>
      <HealthStatus />
    </main>
  );
}
