import { Link } from 'react-router';
import AuthForm from '../components/AuthForm';
import { useRegister } from '../hooks/useAuth';

export default function RegisterPage() {
  const register = useRegister();

  return (
    <AuthForm
      title="Create an account"
      submitLabel="Create account"
      pendingLabel="Creating account…"
      passwordAutoComplete="new-password"
      minPasswordLength={8}
      isPending={register.isPending}
      serverError={register.error?.message ?? null}
      onSubmit={(credentials) => register.mutate(credentials)}
      footer={
        <p>
          Already have an account? <Link to="/login">Log in</Link>
        </p>
      }
    />
  );
}
