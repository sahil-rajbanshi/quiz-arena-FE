import { useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowRight, Eye, EyeOff, Lock, Mail } from 'lucide-react';
import { Alert } from '../components/ui/Alert';
import { Spinner } from '../components/ui/Spinner';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { AuthShell } from '../features/auth/AuthShell';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { describeDetails, describeError, isApiError } from '../lib/errors';
import { safeNextPath, validateLogin, type FieldErrors } from '../lib/validation';

export function LoginPage() {
  useDocumentTitle('Log in');
  const { login, isAuthenticated } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const next = safeNextPath(searchParams.get('next'));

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

  const clearFieldError = (field: 'email' | 'password') => {
    setFieldErrors((current) => {
      if (!(field in current)) return current;
      const nextErrors = { ...current };
      delete nextErrors[field];
      return nextErrors;
    });
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setFormError(null);
    setDetails([]);

    const errors = validateLogin({ email, password });
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    setSubmitting(true);
    try {
      const user = await login({ email: email.trim(), password });
      toast.success(`Welcome back, ${user.username}!`);
      navigate(next, { replace: true });
    } catch (error) {
      if (isApiError(error) && error.code === 'VALIDATION_ERROR' && error.details?.length) {
        const nextFieldErrors: FieldErrors = {};
        for (const detail of error.details) {
          if (detail.path === 'email' || detail.path === 'password') {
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

  const registerLink = next !== '/' ? `/register?next=${encodeURIComponent(next)}` : '/register';

  return (
    <AuthShell
      eyebrow="Welcome back"
      title="Log in to Quiz Arena"
      subtitle="Pick up where you left off — your quizzes, rooms and stats are waiting."
      footer={
        <>
          New to Quiz Arena? <Link to={registerLink}>Create a free account</Link>
        </>
      }
    >
      <form className="form" onSubmit={handleSubmit} noValidate>
        {formError && <Alert tone="error" title={formError} details={details} />}

        <div className="field">
          <label className="label" htmlFor="login-email">
            Email
          </label>
          <div className={`input-wrap${fieldErrors.email ? ' has-error' : ''}`}>
            <Mail size={17} className="input-wrap__icon" aria-hidden="true" />
            <input
              id="login-email"
              className="input input--with-icon"
              type="email"
              inputMode="email"
              autoComplete="email"
              placeholder="you@example.com"
              value={email}
              onChange={(event) => {
                setEmail(event.target.value);
                clearFieldError('email');
              }}
              aria-invalid={Boolean(fieldErrors.email)}
              aria-describedby={fieldErrors.email ? 'login-email-error' : undefined}
              maxLength={254}
              required
            />
          </div>
          {fieldErrors.email && (
            <p className="field-error" id="login-email-error">
              {fieldErrors.email}
            </p>
          )}
        </div>

        <div className="field">
          <label className="label" htmlFor="login-password">
            Password
          </label>
          <div className={`input-wrap${fieldErrors.password ? ' has-error' : ''}`}>
            <Lock size={17} className="input-wrap__icon" aria-hidden="true" />
            <input
              id="login-password"
              className="input input--with-icon input--with-trailing"
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              placeholder="Enter your password"
              value={password}
              onChange={(event) => {
                setPassword(event.target.value);
                clearFieldError('password');
              }}
              aria-invalid={Boolean(fieldErrors.password)}
              aria-describedby={fieldErrors.password ? 'login-password-error' : undefined}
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
          {fieldErrors.password && (
            <p className="field-error" id="login-password-error">
              {fieldErrors.password}
            </p>
          )}
        </div>

        <button type="submit" className="btn btn-primary btn-lg btn-block" disabled={submitting}>
          {submitting ? <Spinner size={18} /> : null}
          {submitting ? 'Logging in…' : 'Log in'}
          {!submitting && <ArrowRight size={18} aria-hidden="true" />}
        </button>
      </form>
    </AuthShell>
  );
}
