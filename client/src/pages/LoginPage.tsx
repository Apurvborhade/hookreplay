import { Link } from 'react-router';
import AuthForm from '../components/AuthForm';
import { useLogin } from '../hooks/useAuth';

export default function LoginPage() {
  const login = useLogin();

  return (
    <AuthForm
      title="Log in"
      submitLabel="Log in"
      pendingLabel="Logging in…"
      passwordAutoComplete="current-password"
      minPasswordLength={1}
      isPending={login.isPending}
      serverError={login.error?.message ?? null}
      onSubmit={(credentials) => login.mutate(credentials)}
      footer={
        <p>
          No account yet? <Link to="/register">Create one</Link>
        </p>
      }
    />
  );
}
