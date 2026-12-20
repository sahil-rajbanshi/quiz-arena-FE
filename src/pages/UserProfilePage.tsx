import { Link, useParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  CalendarDays,
  Pencil,
  RefreshCw,
  SearchX,
  Target,
  Trophy,
  UserRound,
  Users,
} from 'lucide-react';
import { usersApi } from '../api/client';
import { Alert } from '../components/ui/Alert';
import { Avatar } from '../components/ui/Avatar';
import { Badge } from '../components/ui/Badge';
import { PageLoader } from '../components/ui/Spinner';
import { useAuth } from '../context/AuthContext';
import { useAsyncData } from '../hooks/useAsyncData';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { describeError, isApiError } from '../lib/errors';
import { formatDate, formatNumber, formatRelative, ordinal } from '../lib/format';

export function UserProfilePage() {
  const { id } = useParams<{ id: string }>();
  const { user: viewer } = useAuth();
  const profileQuery = useAsyncData(
    (signal) => usersApi.getPublic(id ?? '', signal),
    [id],
    { enabled: Boolean(id) },
  );
  const profile = profileQuery.data?.user ?? null;
  const isSelf = Boolean(viewer && profile && viewer.id === profile.id);

  useDocumentTitle(profile ? `${profile.username} · Profile` : 'Player profile');

  if (profileQuery.loading && !profile) {
    return (
      <div className="page container">
        <PageLoader label="Loading profile…" />
      </div>
    );
  }

  if (!profile) {
    const error = profileQuery.error;
    const notFound =
      !error || (isApiError(error) && (error.code === 'USER_NOT_FOUND' || error.status === 404));

    return (
      <div className="page container">
        <div className="room-gate">
          <div className={`room-gate__card card room-gate__card--${notFound ? 'warning' : 'danger'}`}>
            <div className="room-gate__icon" aria-hidden="true">
              {notFound ? <SearchX size={28} /> : <AlertCircle size={28} />}
            </div>
            <h1 className="room-gate__title">{notFound ? 'Player not found' : 'Could not load this profile'}</h1>
            <p className="room-gate__subtitle">
              {notFound
                ? 'We couldn’t find a Quiz Arena player with that link. They may have joined under a different account.'
                : describeError(error)}
            </p>
            <div className="room-gate__actions">
              <Link to="/quizzes" className="btn btn-primary btn-lg">
                <ArrowLeft size={17} aria-hidden="true" />
                Browse quizzes
              </Link>
              {!notFound && (
                <button
                  type="button"
                  className="btn btn-secondary btn-lg"
                  onClick={profileQuery.reload}
                >
                  <RefreshCw size={17} aria-hidden="true" />
                  Try again
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  const { stats } = profile;
  const winRate = stats.gamesPlayed > 0 ? Math.round((stats.gamesWon / stats.gamesPlayed) * 100) : 0;
  const avgScore = stats.gamesPlayed > 0 ? Math.round(stats.totalScore / stats.gamesPlayed) : 0;

  return (
    <div className="page container user-profile-page">
      <Link to="/quizzes" className="breadcrumb">
        <ArrowLeft size={15} aria-hidden="true" />
        Back to quizzes
      </Link>

      <section className="user-hero card">
        <div className="user-hero__glow" aria-hidden="true" />
        <Avatar
          username={profile.username}
          avatarUrl={profile.avatarUrl}
          seed={profile.id}
          size={104}
          className="user-hero__avatar"
        />
        <div className="user-hero__main">
          <div className="user-hero__badges">
            <Badge tone="primary" icon={<UserRound size={13} aria-hidden="true" />}>
              Player
            </Badge>
            {isSelf && <Badge tone="accent">That’s you</Badge>}
            {profile.stats.gamesWon > 0 && (
              <Badge tone="success" icon={<Trophy size={13} aria-hidden="true" />}>
                {stats.gamesWon}× winner
              </Badge>
            )}
          </div>
          <h1 className="user-hero__name">{profile.username}</h1>
          <p className="user-hero__joined">
            <CalendarDays size={15} aria-hidden="true" />
            Joined {formatDate(profile.createdAt)} · {formatRelative(profile.createdAt)}
          </p>
        </div>
        {isSelf && (
          <Link to="/profile" className="btn btn-secondary user-hero__edit">
            <Pencil size={16} aria-hidden="true" />
            Edit profile
          </Link>
        )}
      </section>

      <dl className="stat-grid stat-grid--four user-stats">
        <div className="stat-card card">
          <span className="stat-card__icon stat-card__icon--primary" aria-hidden="true">
            <Users size={19} />
          </span>
          <dt>Games played</dt>
          <dd>{formatNumber(stats.gamesPlayed)}</dd>
        </div>
        <div className="stat-card card">
          <span className="stat-card__icon stat-card__icon--accent" aria-hidden="true">
            <Trophy size={19} />
          </span>
          <dt>Games won</dt>
          <dd>{formatNumber(stats.gamesWon)}</dd>
        </div>
        <div className="stat-card card">
          <span className="stat-card__icon stat-card__icon--success" aria-hidden="true">
            <Target size={19} />
          </span>
          <dt>Win rate</dt>
          <dd>{winRate}%</dd>
        </div>
        <div className="stat-card card">
          <span className="stat-card__icon stat-card__icon--info" aria-hidden="true">
            <Trophy size={19} />
          </span>
          <dt>Total score</dt>
          <dd>{formatNumber(stats.totalScore)}</dd>
        </div>
      </dl>

      <div className="user-grid">
        <section className="card user-summary">
          <header className="card-head">
            <h2>
              <Target size={18} aria-hidden="true" />
              At a glance
            </h2>
          </header>
          {stats.gamesPlayed === 0 ? (
            <Alert tone="info" title="No games played yet">
              {isSelf
                ? 'Join a live room with a code or invite link — your finishes and scores will appear here.'
                : `${profile.username} hasn’t finished a live game yet. Their stats will appear as soon as they do.`}
            </Alert>
          ) : (
            <ul className="user-highlights">
              <li>
                <span>Average score per game</span>
                <strong>{formatNumber(avgScore)} pts</strong>
              </li>
              <li>
                <span>Best finish</span>
                <strong>{stats.gamesWon > 0 ? `${ordinal(1)} place` : '—'}</strong>
              </li>
              <li>
                <span>Win rate</span>
                <strong>
                  {winRate}% <small>({formatNumber(stats.gamesWon)} of {formatNumber(stats.gamesPlayed)})</small>
                </strong>
              </li>
              <li>
                <span>Total points earned</span>
                <strong>{formatNumber(stats.totalScore)} pts</strong>
              </li>
            </ul>
          )}
        </section>

        <aside className="card user-next">
          <header className="card-head">
            <h2>Play together</h2>
          </header>
          <p>
            Got a room code? Join {isSelf ? 'a' : `${profile.username}’s`} next game — or host one
            of your own and share the invite link.
          </p>
          <div className="user-next__actions">
            <Link to="/quizzes" className="btn btn-primary btn-block">
              Find a quiz to host
            </Link>
            {isSelf ? (
              <Link to="/history" className="btn btn-secondary btn-block">
                View your game history
              </Link>
            ) : (
              <Link to="/" className="btn btn-secondary btn-block">
                Enter a room code
              </Link>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
