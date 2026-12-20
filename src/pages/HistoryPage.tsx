import { Link, useSearchParams } from 'react-router-dom';
import {
  ArrowRight,
  Clock,
  History as HistoryIcon,
  ListChecks,
  Medal,
  RefreshCw,
  Target,
  Trophy,
  Users,
} from 'lucide-react';
import { usersApi } from '../api/client';
import { Alert } from '../components/ui/Alert';
import { Badge } from '../components/ui/Badge';
import { EmptyState } from '../components/ui/EmptyState';
import { Pagination } from '../components/ui/Pagination';
import { Spinner } from '../components/ui/Spinner';
import { useAuth } from '../context/AuthContext';
import { useAsyncData } from '../hooks/useAsyncData';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { describeError } from '../lib/errors';
import {
  formatDateTime,
  formatNumber,
  formatRelative,
  ordinal,
  pluralize,
} from '../lib/format';

const PAGE_SIZE = 10;

export function HistoryPage() {
  useDocumentTitle('Game history');
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const page = Math.max(1, Number(searchParams.get('page')) || 1);

  const gamesQuery = useAsyncData(
    (signal) => usersApi.myGames({ page, limit: PAGE_SIZE }, signal),
    [page],
  );
  const data = gamesQuery.data;

  const goToPage = (nextPage: number) => {
    setSearchParams(
      (current) => {
        const next = new URLSearchParams(current);
        if (nextPage > 1) next.set('page', String(nextPage));
        else next.delete('page');
        return next;
      },
      { replace: true },
    );
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const stats = user?.stats;
  const winRate =
    stats && stats.gamesPlayed > 0 ? Math.round((stats.gamesWon / stats.gamesPlayed) * 100) : 0;

  return (
    <div className="page container history-page">
      <header className="page-head">
        <div>
          <p className="eyebrow">Your record</p>
          <h1 className="page-title">Game history</h1>
          <p className="page-subtitle">
            Every finished game you played, with your score and final rank. Open any one to review
            your answers.
          </p>
        </div>
        <div className="page-head__actions">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={gamesQuery.reload}
            disabled={gamesQuery.loading}
          >
            {gamesQuery.loading ? <Spinner size={16} /> : <RefreshCw size={16} aria-hidden="true" />}
            Refresh
          </button>
          <Link to="/quizzes" className="btn btn-primary">
            Play another quiz
            <ArrowRight size={16} aria-hidden="true" />
          </Link>
        </div>
      </header>

      {stats && (
        <dl className="stat-grid stat-grid--four">
          <div className="stat-card card">
            <span className="stat-card__icon stat-card__icon--primary" aria-hidden="true">
              <HistoryIcon size={19} />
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
              <Medal size={19} />
            </span>
            <dt>Total points</dt>
            <dd>{formatNumber(stats.totalScore)}</dd>
          </div>
        </dl>
      )}

      {gamesQuery.error && !data ? (
        <Alert
          tone="error"
          title="Could not load your game history"
          action={
            <button type="button" className="btn btn-secondary btn-sm" onClick={gamesQuery.reload}>
              Try again
            </button>
          }
        >
          {describeError(gamesQuery.error)}
        </Alert>
      ) : gamesQuery.loading && !data ? (
        <div className="history-list">
          {Array.from({ length: 4 }, (_, index) => (
            <div key={index} className="history-row card history-row--skeleton" aria-hidden="true">
              <div className="skeleton skeleton--avatar" />
              <div className="history-row__main">
                <div className="skeleton skeleton--line skeleton--short" />
                <div className="skeleton skeleton--line" />
              </div>
              <div className="skeleton skeleton--button" />
            </div>
          ))}
        </div>
      ) : data && data.items.length === 0 ? (
        <EmptyState
          icon={<HistoryIcon size={28} aria-hidden="true" />}
          title={page > 1 ? 'Nothing on this page' : 'No finished games yet'}
          message={
            page > 1
              ? 'Head back to the first page of your history.'
              : 'Join a live room with a code or invite link and your finished games will show up here with full score breakdowns.'
          }
          action={
            page > 1 ? (
              <button type="button" className="btn btn-secondary" onClick={() => goToPage(1)}>
                Back to page 1
              </button>
            ) : (
              <Link to="/quizzes" className="btn btn-primary">
                Find a quiz to play
              </Link>
            )
          }
        />
      ) : data ? (
        <>
          <div className="results-bar">
            <span>
              <ListChecks size={15} aria-hidden="true" /> {pluralize(data.total, 'finished game')}
            </span>
          </div>

          <ol className={`history-list${gamesQuery.loading ? ' is-refreshing' : ''}`}>
            {data.items.map((game) => {
              const first = game.rank === 1 && game.score > 0;
              return (
                <li key={game.code}>
                  <article className={`history-row card${first ? ' history-row--winner' : ''}`}>
                    <div
                      className={`history-row__rank${first ? ' history-row__rank--first' : ''}`}
                      aria-label={`Rank ${game.rank} of ${game.totalPlayers}`}
                    >
                      {first ? <Trophy size={20} aria-hidden="true" /> : ordinal(game.rank)}
                    </div>

                    <div className="history-row__main">
                      <div className="history-row__title">
                        <h2>{game.quizTitle}</h2>
                        {first && (
                          <Badge tone="accent" icon={<Trophy size={13} aria-hidden="true" />}>
                            {game.totalPlayers > 1 ? 'Winner' : 'Solo win'}
                          </Badge>
                        )}
                      </div>
                      <div className="history-row__meta">
                        <span>
                          <Users size={14} aria-hidden="true" />
                          {ordinal(game.rank)} of {pluralize(game.totalPlayers, 'player')}
                        </span>
                        <span title={formatDateTime(game.finishedAt)}>
                          <Clock size={14} aria-hidden="true" />
                          Finished {formatRelative(game.finishedAt)}
                        </span>
                        <span>
                          Room <code>{game.code}</code>
                        </span>
                      </div>
                    </div>

                    <div className="history-row__score">
                      <span>Score</span>
                      <strong>{formatNumber(game.score)}</strong>
                    </div>

                    <Link
                      to={`/rooms/${game.code}`}
                      className="btn btn-secondary btn-sm history-row__action"
                    >
                      Review results
                      <ArrowRight size={15} aria-hidden="true" />
                    </Link>
                  </article>
                </li>
              );
            })}
          </ol>

          <Pagination
            page={data.page}
            limit={data.limit}
            total={data.total}
            hasMore={data.hasMore}
            busy={gamesQuery.loading}
            onChange={goToPage}
          />
        </>
      ) : null}
    </div>
  );
}
