import { useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowRight, AtSign, Eye, EyeOff, Lock, UserRound } from 'lucide-react';
import { Alert } from '../components/ui/Alert';
import { Spinner } from '../components/ui/Spinner';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { AuthShell } from '../features/auth/AuthShell';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { describeDetails, describeError, isApiError } from '../lib/errors';
import {
  safeNextPath,
  validateRegister,
  type FieldErrors,
} from '../lib/validation';

export function RegisterPage() {
  useDocumentTitle('Create account');
  const { register, isAuthenticated } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const next = safeNextPath(searchParams.get('next'));

  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [details, setDetails] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);

  if (isAuthenticated && !submitting) {
    return <Navigate to={next} replace />;
  }

  const clearError = (field: string) => {
    if (fieldErrors[field]) {
      setFieldErrors((current) => {
        const rest = { ...current };
        delete rest[field];
        return rest;
      });
    }
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setFormError(null);
    setDetails([]);

    const errors = validateRegister({ username, email, password });
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    setSubmitting(true);
    try {
      const user = await register({
        username: username.trim(),
        email: email.trim(),
        password,
      });
      toast.success(`Welcome to Quiz Arena, ${user.username}!`);
      navigate(next, { replace: true });
    } catch (error) {
      if (isApiError(error) && error.code === 'EMAIL_TAKEN') {
        setFieldErrors({ email: 'That email is already registered. Try logging in instead.' });
      } else if (isApiError(error) && error.code === 'USERNAME_TAKEN') {
        setFieldErrors({ username: 'That username is already taken. Pick another one.' });
      } else if (isApiError(error) && error.code === 'VALIDATION_ERROR' && error.details?.length) {
        const nextFieldErrors: FieldErrors = {};
        for (const detail of error.details) {
          if (['username', 'email', 'password'].includes(detail.path)) {
            nextFieldErrors[detail.path] = detail.message;
          }
        }
        if (Object.keys(nextFieldErrors).length > 0) {
          setFieldErrors(nextFieldErrors);
        } else {
          setFormError(describeError(error));
          setDetails(describeDetails(error));
        }
      } else {
        setFormError(describeError(error));
      }
    } finally {
      setSubmitting(false);
    }
  };

  const loginLink = next !== '/' ? `/login?next=${encodeURIComponent(next)}` : '/login';

  return (
    <AuthShell
      eyebrow="Join the arena"
      title="Create your account"
      subtitle="Free forever. Build quizzes, host live rooms and track your stats."
      footer={
        <>
          Already have an account? <Link to={loginLink}>Log in</Link>
        </>
      }
    >
      <form className="form" onSubmit={handleSubmit} noValidate>
        {formError && <Alert tone="error" title={formError} details={details} />}

        <div className="field">
          <label className="label" htmlFor="register-username">
            Username
          </label>
          <div className={`input-wrap${fieldErrors.username ? ' has-error' : ''}`}>
            <UserRound size={17} className="input-wrap__icon" aria-hidden="true" />
            <input
              id="register-username"
              className="input input--with-icon"
              type="text"
              autoComplete="username"
              placeholder="e.g. quiz_champion"
              value={username}
              onChange={(event) => {
                setUsername(event.target.value);
                clearError('username');
              }}
              aria-invalid={Boolean(fieldErrors.username)}
              aria-describedby={fieldErrors.username ? 'register-username-error' : 'register-username-hint'}
              maxLength={24}
              required
            />
          </div>
          {fieldErrors.username ? (
            <p className="field-error" id="register-username-error">
              {fieldErrors.username}
            </p>
          ) : (
            <p className="hint" id="register-username-hint">
              3–24 characters. Letters, numbers and underscores only.
            </p>
          )}
        </div>

        <div className="field">
          <label className="label" htmlFor="register-email">
            Email
          </label>
          <div className={`input-wrap${fieldErrors.email ? ' has-error' : ''}`}>
            <AtSign size={17} className="input-wrap__icon" aria-hidden="true" />
            <input
              id="register-email"
              className="input input--with-icon"
              type="email"
              inputMode="email"
              autoComplete="email"
              placeholder="you@example.com"
              value={email}
              onChange={(event) => {
                setEmail(event.target.value);
                clearError('email');
              }}
              aria-invalid={Boolean(fieldErrors.email)}
              aria-describedby={fieldErrors.email ? 'register-email-error' : undefined}
              maxLength={254}
              required
            />
          </div>
          {fieldErrors.email && (
            <p className="field-error" id="register-email-error">
              {fieldErrors.email}
            </p>
          )}
        </div>

        <div className="field">
          <label className="label" htmlFor="register-password">
            Password
          </label>
          <div className={`input-wrap${fieldErrors.password ? ' has-error' : ''}`}>
            <Lock size={17} className="input-wrap__icon" aria-hidden="true" />
            <input
              id="register-password"
              className="input input--with-icon input--with-trailing"
              type={showPassword ? 'text' : 'password'}
              autoComplete="new-password"
              placeholder="At least 8 characters"
              value={password}
              onChange={(event) => {
                setPassword(event.target.value);
                clearError('password');
              }}
              aria-invalid={Boolean(fieldErrors.password)}
              aria-describedby={fieldErrors.password ? 'register-password-error' : 'register-password-hint'}
              maxLength={128}
              required
            />
            <button
              type="button"
              className="input-wrap__toggle"
              onClick={() => setShowPassword((show) => !show)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              tabIndex={-1}
            >
              {showPassword ? <EyeOff size={17} aria-hidden="true" /> : <Eye size={17} aria-hidden="true" />}
            </button>
          </div>
          {fieldErrors.password ? (
            <p className="field-error" id="register-password-error">
              {fieldErrors.password}
            </p>
          ) : (
            <p className="hint" id="register-password-hint">
              8–128 characters. A passphrase works great.
            </p>
          )}
        </div>

        <button type="submit" className="btn btn-primary btn-lg btn-block" disabled={submitting}>
          {submitting ? <Spinner size={18} /> : null}
          {submitting ? 'Creating account…' : 'Create account'}
          {!submitting && <ArrowRight size={18} aria-hidden="true" />}
        </button>
        <p className="form__legal">
          By creating an account you agree to play fair and have fun.
        </p>
      </form>
    </AuthShell>
  );
}
