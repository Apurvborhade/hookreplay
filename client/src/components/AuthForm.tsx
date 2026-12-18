import { useId, useState, type FormEvent, type ReactNode } from 'react';
import type { Credentials } from '../api/auth';
import { usePageTitle } from '../hooks/usePageTitle';
import Brand from './Brand';

type Props = {
  title: string;
  submitLabel: string;
  pendingLabel: string;
  passwordAutoComplete: 'current-password' | 'new-password';
  minPasswordLength: number;
  isPending: boolean;
  serverError: string | null;
  onSubmit: (credentials: Credentials) => void;
  footer: ReactNode;
};

type FieldErrors = Partial<Record<keyof Credentials, string>>;

const EMAIL_PATTERN = /^\S+@\S+\.\S+$/;

function validate({ email, password }: Credentials, minPasswordLength: number): FieldErrors {
  const errors: FieldErrors = {};
  if (!email.trim()) errors.email = 'Enter your email address.';
  else if (!EMAIL_PATTERN.test(email.trim())) errors.email = 'Enter a valid email address.';

  if (!password) errors.password = 'Enter your password.';
  else if (password.length < minPasswordLength) {
    errors.password = `Use at least ${minPasswordLength} characters.`;
  }
  return errors;
}

export default function AuthForm(props: Props) {
  const id = useId();
  usePageTitle(props.title);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<FieldErrors>({});

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const credentials = { email: email.trim(), password };
    const found = validate(credentials, props.minPasswordLength);
    setErrors(found);
    if (Object.keys(found).length === 0) props.onSubmit(credentials);
  }

  return (
    <main className="page auth-page">
      <Brand />
      <div className="auth-columns">
        <div className="auth-intro">
          <p className="auth-tagline">See every webhook. Send it again.</p>
          <p className="lede">
            HookReplay saves each webhook exactly as it arrived, forwards it to your server, and
            tries again if your server fails.
          </p>
          <ul className="auth-example" aria-label="Example of a delivery">
            <li>
              Webhook saved <span className="status status--succeeded">Received</span>
            </li>
            <li>
              Attempt 1: your server is down <span className="status status--failed">500</span>
            </li>
            <li>
              Attempt 2: your server is back <span className="status status--succeeded">200</span>
            </li>
          </ul>
        </div>
        <div className="auth-panel">
          <h1>{props.title}</h1>
          <form className="stacked-form" onSubmit={handleSubmit} noValidate>
            {props.serverError && (
              <p className="form-error" role="alert">
                {props.serverError}
              </p>
            )}

            <div className="field">
              <label htmlFor={`${id}-email`}>Email</label>
              <input
                id={`${id}-email`}
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                aria-invalid={errors.email ? true : undefined}
                aria-describedby={errors.email ? `${id}-email-error` : undefined}
              />
              {errors.email && (
                <p id={`${id}-email-error`} className="field-error">
                  {errors.email}
                </p>
              )}
            </div>

            <div className="field">
              <label htmlFor={`${id}-password`}>Password</label>
              <input
                id={`${id}-password`}
                type="password"
                autoComplete={props.passwordAutoComplete}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                aria-invalid={errors.password ? true : undefined}
                aria-describedby={errors.password ? `${id}-password-error` : undefined}
              />
              {errors.password && (
                <p id={`${id}-password-error`} className="field-error">
                  {errors.password}
                </p>
              )}
            </div>

            <button type="submit" className="button-primary" disabled={props.isPending}>
              {props.isPending ? props.pendingLabel : props.submitLabel}
            </button>
          </form>
          <p className="auth-footer">{props.footer}</p>
        </div>
      </div>
    </main>
  );
}
