import { useEffect, useRef } from 'react';
import { Link, Outlet, useLocation } from 'react-router';
import { useCurrentUser, useLogout } from '../hooks/useAuth';
import { useLiveUpdates } from '../hooks/useLiveUpdates';

export default function AppLayout() {
  const { data: user } = useCurrentUser();
  const logout = useLogout();
  useLiveUpdates();

  // The browser does this when it loads a page, but not when React swaps one for another.
  // Without it, keyboard and screen reader users stay where the old page's link was.
  const main = useRef<HTMLElement>(null);
  const { pathname } = useLocation();
  const shownPath = useRef(pathname);
  useEffect(() => {
    if (shownPath.current === pathname) return;
    shownPath.current = pathname;
    main.current?.focus();
  }, [pathname]);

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
      <main ref={main} tabIndex={-1}>
        <Outlet />
      </main>
    </div>
  );
}
