import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AtSign,
  CalendarDays,
  Check,
  ExternalLink,
  History as HistoryIcon,
  Image as ImageIcon,
  ListChecks,
  LogOut,
  Save,
  ShieldCheck,
  Target,
  Trophy,
  UserRound,
} from 'lucide-react';
import { usersApi } from '../api/client';
import { Alert } from '../components/ui/Alert';
import { Avatar } from '../components/ui/Avatar';
import { Badge } from '../components/ui/Badge';
import { Spinner } from '../components/ui/Spinner';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { describeError, isApiError } from '../lib/errors';
import { formatDate, formatNumber, ordinal } from '../lib/format';
import { validateProfileUpdate, type FieldErrors } from '../lib/validation';
import type { UpdateMeInput } from '../types/api';

export function ProfilePage() {
  useDocumentTitle('Profile & settings');
  const { user, updateUser, refreshProfile, logout } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  const [username, setUsername] = useState(user?.username ?? '');
  const [avatarUrl, setAvatarUrl] = useState(user?.avatarUrl ?? '');
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  // Keep the form in sync when the cached profile is replaced (e.g. after save).
  useEffect(() => {
    if (!user) return;
    setUsername(user.username);
    setAvatarUrl(user.avatarUrl ?? '');
    setErrors({});
    setFormError(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id, user?.username, user?.avatarUrl]);

  // Pull fresh stats whenever the page opens.
  useEffect(() => {
    let cancelled = false;
    setRefreshing(true);
    refreshProfile()
      .catch(() => undefined)
      .finally(() => {
        if (!cancelled) setRefreshing(false);
      });
    return () => {
      cancelled = true;
    };
  }, [refreshProfile]);

  const trimmedUsername = username.trim();
  const trimmedAvatar = avatarUrl.trim();
  const usernameChanged = Boolean(user && trimmedUsername !== user.username);
  const avatarChanged = Boolean(user && trimmedAvatar !== (user.avatarUrl ?? ''));
  const dirty = usernameChanged || avatarChanged;

  const patch = useMemo<UpdateMeInput>(() => {
    const next: UpdateMeInput = {};
    if (usernameChanged) next.username = trimmedUsername;
    if (avatarChanged) next.avatarUrl = trimmedAvatar || null;
    return next;
  }, [usernameChanged, avatarChanged, trimmedUsername, trimmedAvatar]);

  const previewUrl = trimmedAvatar && /^https?:\/\//i.test(trimmedAvatar) ? trimmedAvatar : null;

  const clearError = (field: 'username' | 'avatarUrl') => {
    setFormError(null);
    setErrors((current) => {
      if (!(field in current)) return current;
      const next = { ...current };
      delete next[field];
      return next;
    });
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!user || saving || !dirty) return;
    setFormError(null);

    const nextErrors = validateProfileUpdate({ username, avatarUrl });
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setSaving(true);
    try {
      const { user: updated } = await usersApi.updateMe(patch);
      updateUser(updated);
      toast.success(
        usernameChanged && avatarChanged
          ? 'Profile updated.'
          : usernameChanged
            ? 'Username updated.'
            : 'Avatar updated.',
      );
    } catch (error) {
      if (isApiError(error) && error.code === 'USERNAME_TAKEN') {
        setErrors({ username: 'That username is already taken. Pick another one.' });
      } else if (isApiError(error) && error.code === 'VALIDATION_ERROR' && error.details?.length) {
        const mapped: FieldErrors = {};
        for (const detail of error.details) {
          if (detail.path === 'username' || detail.path === 'avatarUrl') {
            mapped[detail.path] = detail.message;
          }
        }
        if (Object.keys(mapped).length > 0) {
          setErrors(mapped);
        } else {
          setFormError(describeError(error));
        }
      } else {
        setFormError(describeError(error));
      }
    } finally {
      setSaving(false);
    }
  };

  const handleReset = () => {
    if (!user) return;
    setUsername(user.username);
    setAvatarUrl(user.avatarUrl ?? '');
    setErrors({});
    setFormError(null);
  };

  const handleLogout = async () => {
    await logout();
    toast.info('You have been logged out.');
    navigate('/');
  };

  if (!user) return null;

  const stats = user.stats;
  const winRate =
    stats.gamesPlayed > 0 ? Math.round((stats.gamesWon / stats.gamesPlayed) * 100) : 0;
  const bestRankLabel = stats.gamesWon > 0 ? `${stats.gamesWon}× 1st place` : 'No wins yet';

  return (
    <div className="page container profile-page">
      <header className="page-head">
        <div>
          <p className="eyebrow">Account</p>
          <h1 className="page-title">Profile &amp; settings</h1>
          <p className="page-subtitle">
            How you show up on leaderboards and public profiles. Your stats update automatically
            after every finished game.
          </p>
        </div>
        <Link to={`/users/${user.id}`} className="btn btn-secondary">
          <ExternalLink size={16} aria-hidden="true" />
          View public profile
        </Link>
      </header>

      <div className="profile-grid">
        <aside className="profile-side">
          <section className="card profile-card">
            <div className="profile-card__banner" aria-hidden="true" />
            <div className="profile-card__avatar">
              <Avatar
                username={trimmedUsername || user.username}
                avatarUrl={previewUrl}
                seed={user.id}
                size={92}
              />
            </div>
            <h2 className="profile-card__name">{user.username}</h2>
            <p className="profile-card__email">
              <AtSign size={14} aria-hidden="true" />
              {user.email}
            </p>
            <div className="profile-card__badges">
              <Badge tone="primary" icon={<ShieldCheck size={13} aria-hidden="true" />}>
                Member since {formatDate(user.createdAt)}
              </Badge>
            </div>
            <dl className="profile-card__facts">
              <div>
                <dt>
                  <Trophy size={14} aria-hidden="true" /> Record
                </dt>
                <dd>{bestRankLabel}</dd>
              </div>
              <div>
                <dt>
                  <Target size={14} aria-hidden="true" /> Win rate
                </dt>
                <dd>{winRate}%</dd>
              </div>
              <div>
                <dt>
                  <UserRound size={14} aria-hidden="true" /> Public profile
                </dt>
                <dd>
                  <Link to={`/users/${user.id}`} className="text-link">
                    /users/{user.id.slice(0, 8)}…
                  </Link>
                </dd>
              </div>
            </dl>
          </section>

          <nav className="card profile-links" aria-label="Account shortcuts">
            <Link to="/quizzes/mine" className="profile-link">
              <span className="profile-link__icon profile-link__icon--primary">
                <ListChecks size={17} aria-hidden="true" />
              </span>
              <span>
                <strong>My quizzes</strong>
                <small>Manage quizzes you built</small>
              </span>
            </Link>
            <Link to="/history" className="profile-link">
              <span className="profile-link__icon profile-link__icon--accent">
                <HistoryIcon size={17} aria-hidden="true" />
              </span>
              <span>
                <strong>Game history</strong>
                <small>Review past games and answers</small>
              </span>
            </Link>
            <Link to="/status" className="profile-link">
              <span className="profile-link__icon profile-link__icon--success">
                <ShieldCheck size={17} aria-hidden="true" />
              </span>
              <span>
                <strong>System status</strong>
                <small>API health and live metrics</small>
              </span>
            </Link>
          </nav>
        </aside>

        <div className="profile-main">
          <section className="card profile-stats" aria-labelledby="profile-stats-title">
            <header className="card-head">
              <h2 id="profile-stats-title">
                <Target size={18} aria-hidden="true" />
                Your stats
              </h2>
              {refreshing && (
                <span className="profile-stats__refreshing">
                  <Spinner size={14} /> Updating…
                </span>
              )}
            </header>
            <dl className="stat-grid stat-grid--three profile-stats__grid">
              <div className="stat-card stat-card--flat">
                <dt>Games played</dt>
                <dd>{formatNumber(stats.gamesPlayed)}</dd>
              </div>
              <div className="stat-card stat-card--flat">
                <dt>Games won</dt>
                <dd>{formatNumber(stats.gamesWon)}</dd>
              </div>
              <div className="stat-card stat-card--flat">
                <dt>Total score</dt>
                <dd>{formatNumber(stats.totalScore)}</dd>
              </div>
            </dl>
            <p className="hint profile-stats__hint">
              {stats.gamesPlayed === 0
                ? 'Play your first live game to start building a record.'
                : `Your average score is ${formatNumber(
                    Math.round(stats.totalScore / stats.gamesPlayed),
                  )} points per game — best finish so far: ${
                    stats.gamesWon > 0 ? ordinal(1) : '—'
                  }.`}
            </p>
          </section>

          <section className="card profile-edit" aria-labelledby="profile-edit-title">
            <header className="card-head">
              <h2 id="profile-edit-title">
                <Save size={18} aria-hidden="true" />
                Edit profile
              </h2>
              {dirty && <Badge tone="warning">Unsaved changes</Badge>}
            </header>

            <form className="form" onSubmit={handleSubmit} noValidate>
              {formError && <Alert tone="error" title={formError} />}

              <div className="field">
                <div className="label-row">
                  <label className="label" htmlFor="profile-username">
                    Username
                  </label>
                  <span className="char-count">{username.length}/24</span>
                </div>
                <div className={`input-wrap${errors.username ? ' has-error' : ''}`}>
                  <UserRound size={17} className="input-wrap__icon" aria-hidden="true" />
                  <input
                    id="profile-username"
                    className="input input--with-icon"
                    type="text"
                    autoComplete="username"
                    value={username}
                    onChange={(event) => {
                      setUsername(event.target.value);
                      clearError('username');
                    }}
                    maxLength={24}
                    disabled={saving}
                    aria-invalid={Boolean(errors.username)}
                    aria-describedby={errors.username ? 'profile-username-error' : 'profile-username-hint'}
                    required
                  />
                </div>
                {errors.username ? (
                  <p className="field-error" id="profile-username-error">
                    {errors.username}
                  </p>
                ) : (
                  <p className="hint" id="profile-username-hint">
                    3–24 characters. Letters, numbers and underscores only. Shown on leaderboards.
                  </p>
                )}
              </div>

              <div className="field">
                <div className="label-row">
                  <label className="label" htmlFor="profile-avatar">
                    Avatar image URL <span className="label__optional">optional</span>
                  </label>
                  <span className="char-count">{avatarUrl.length}/500</span>
                </div>
                <div className={`input-wrap${errors.avatarUrl ? ' has-error' : ''}`}>
                  <ImageIcon size={17} className="input-wrap__icon" aria-hidden="true" />
                  <input
                    id="profile-avatar"
                    className="input input--with-icon"
                    type="url"
                    inputMode="url"
                    placeholder="https://example.com/avatar.png"
                    value={avatarUrl}
                    onChange={(event) => {
                      setAvatarUrl(event.target.value);
                      clearError('avatarUrl');
                    }}
                    maxLength={500}
                    disabled={saving}
                    aria-invalid={Boolean(errors.avatarUrl)}
                    aria-describedby={errors.avatarUrl ? 'profile-avatar-error' : 'profile-avatar-hint'}
                  />
                </div>
                {errors.avatarUrl ? (
                  <p className="field-error" id="profile-avatar-error">
                    {errors.avatarUrl}
                  </p>
                ) : (
                  <p className="hint" id="profile-avatar-hint">
                    Paste an http(s) image link. Leave it empty to use your initials on a gradient
                    instead.
                  </p>
                )}
              </div>

              <div className="avatar-preview">
                <div className="avatar-preview__sample">
                  <Avatar
                    username={trimmedUsername || user.username}
                    avatarUrl={previewUrl}
                    seed={user.id}
                    size={52}
                  />
                  <div>
                    <strong>Preview</strong>
                    <span>
                      {previewUrl
                        ? 'If the image fails to load, your initials are used instead.'
                        : 'Using your initials on a generated gradient.'}
                    </span>
                  </div>
                </div>
                {trimmedAvatar && (
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => {
                      setAvatarUrl('');
                      clearError('avatarUrl');
                    }}
                    disabled={saving}
                  >
                    Remove avatar
                  </button>
                )}
              </div>

              <div className="profile-edit__actions">
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={handleReset}
                  disabled={!dirty || saving}
                >
                  Reset
                </button>
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={!dirty || saving}
                >
                  {saving ? <Spinner size={16} /> : <Check size={16} aria-hidden="true" />}
                  {saving ? 'Saving…' : 'Save changes'}
                </button>
              </div>
            </form>
          </section>

          <section className="card profile-danger" aria-labelledby="profile-session-title">
            <div>
              <h2 id="profile-session-title">
                <CalendarDays size={18} aria-hidden="true" />
                This device
              </h2>
              <p>
                Logged in as <strong>{user.email}</strong>. Logging out ends this session on this
                device — other tabs signed in with the same account are signed out too.
              </p>
            </div>
            <button type="button" className="btn btn-secondary" onClick={() => void handleLogout()}>
              <LogOut size={16} aria-hidden="true" />
              Log out
            </button>
          </section>
        </div>
      </div>
    </div>
  );
}
