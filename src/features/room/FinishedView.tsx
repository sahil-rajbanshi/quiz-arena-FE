import { useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  Check,
  ClipboardList,
  Clock,
  Crown,
  Home,
  ListChecks,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Trash2,
  Trophy,
  UserX,
  Users,
  X,
} from 'lucide-react';
import { roomsApi } from '../../api/client';
import { AnimatedNumber } from '../../components/ui/AnimatedNumber';
import { Alert } from '../../components/ui/Alert';
import { Avatar } from '../../components/ui/Avatar';
import { Badge } from '../../components/ui/Badge';
import { Spinner } from '../../components/ui/Spinner';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { fireConfetti } from '../../lib/confetti';
import { describeError, isApiError } from '../../lib/errors';
import {
  formatDateTime,
  formatNumber,
  formatResponseTime,
  optionLetter,
  ordinal,
  pluralize,
} from '../../lib/format';
import { cancelAnimation, enter, pop } from '../../lib/motion';
import type {
  AllAnswers,
  GameResults,
  MyReview,
  ReviewQuestion,
} from '../../types/api';
import { LeaderboardList } from './Leaderboard';
import { ResultCards } from './ResultCards';
import { RoomMessage } from './RoomGate';
import { winnersFromLeaderboard, type FinishedSummary } from './roomReducer';

type FinishedTab = 'board' | 'review' | 'all';

interface FinishedViewProps {
  code: string;
  /** Summary from the live `game:finished` event, or null to load via REST. */
  summary: FinishedSummary | null;
  youId: string | null;
  isHost: boolean;
  /** True when the finished room was opened directly (no live socket). */
  standalone?: boolean;
  /** True for persistent rooms that can be reopened for another round or stopped. */
  persistent?: boolean;
  reopening?: boolean;
  onReopen?: () => Promise<void>;
  onStopRoom?: () => void;
}

function summaryFromResults(results: GameResults): FinishedSummary {
  return {
    code: results.code,
    quizTitle: results.quizTitle,
    finishedAt: results.finishedAt,
    totalQuestions: results.totalQuestions,
    leaderboard: results.leaderboard,
    winners: winnersFromLeaderboard(results.leaderboard),
  };
}

/* ------------------------------ Winner banner ------------------------------ */

function WinnerSpotlight({
  summary,
  youId,
  isHost,
}: {
  summary: FinishedSummary;
  youId: string | null;
  isHost: boolean;
}) {
  const winners = summary.winners;
  const iWon = Boolean(youId && winners.some((winner) => winner.userId === youId));
  const playerCount = summary.leaderboard.length;

  const meta = (
    <div className="winner-card__meta">
      <span>
        <Clock size={14} aria-hidden="true" />
        Ended {formatDateTime(summary.finishedAt)}
      </span>
      <span>
        <ListChecks size={14} aria-hidden="true" />
        {summary.totalQuestions !== null
          ? pluralize(summary.totalQuestions, 'question')
          : 'Quiz complete'}
      </span>
      <span>
        <Users size={14} aria-hidden="true" />
        {pluralize(playerCount, 'player')}
      </span>
    </div>
  );

  if (winners.length === 0) {
    return (
      <section className="winner-card card winner-card--none">
        <span className="winner-card__none-icon" aria-hidden="true">
          <Trophy size={30} />
        </span>
        <div className="winner-card__none-copy">
          <p className="eyebrow">Final results · {summary.quizTitle}</p>
          <h1>Nobody made it onto the board</h1>
          <p>
            Every player finished on zero points this time — the questions won. Rematch, anyone?
          </p>
          {meta}
        </div>
      </section>
    );
  }

  if (winners.length === 1) {
    const winner = winners[0];
    return (
      <section className="winner-card card">
        <div className="winner-card__glow" aria-hidden="true" />
        <div className="winner-card__crown" aria-hidden="true">
          <Crown size={30} />
        </div>
        <div className="winner-card__main">
          <p className="eyebrow">Winner · {summary.quizTitle}</p>
          <div className="winner-card__person">
            <Avatar username={winner.username} seed={winner.userId} size={68} />
            <div>
              <h1>{winner.username}</h1>
              <p className="winner-card__score">
                <AnimatedNumber value={winner.score} format={formatNumber} duration={900} delay={220} />{' '}
                <span>points</span>
              </p>
            </div>
          </div>
          <div className="winner-card__badges">
            <Badge tone="accent" icon={<Trophy size={14} aria-hidden="true" />}>
              1st place
            </Badge>
            {iWon && <Badge tone="success">You won!</Badge>}
            {isHost && <Badge tone="primary">You hosted</Badge>}
          </div>
          {meta}
        </div>
      </section>
    );
  }

  return (
    <section className="winner-card card winner-card--tie">
      <div className="winner-card__glow" aria-hidden="true" />
      <div className="winner-card__main">
        <p className="eyebrow">Final results · {summary.quizTitle}</p>
        <div className="winner-card__tie-head">
          <span className="winner-card__tie-icon" aria-hidden="true">
            <Trophy size={26} />
          </span>
          <div>
            <h1>It’s a tie!</h1>
            <p className="winner-card__score">
              <AnimatedNumber
                value={winners[0].score}
                format={formatNumber}
                duration={900}
                delay={220}
              />{' '}
              <span>points each</span>
            </p>
          </div>
          {iWon && <Badge tone="success">You tied for first!</Badge>}
          {isHost && <Badge tone="primary">You hosted</Badge>}
        </div>
        <div className="winner-tie-grid">
          {winners.map((winner) => (
            <div key={winner.userId} className="winner-tie-card">
              <Avatar username={winner.username} seed={winner.userId} size={48} />
              <strong>{winner.username}</strong>
              <span>{formatNumber(winner.score)} pts</span>
              {winner.userId === youId && <Badge tone="primary">You</Badge>}
            </div>
          ))}
        </div>
        {meta}
      </div>
    </section>
  );
}

/* --------------------------------- Tabs ----------------------------------- */

function ReviewQuestionCard({ question }: { question: ReviewQuestion }) {
  const status = question.isCorrect
    ? 'correct'
    : question.selectedIndex !== null
      ? 'wrong'
      : 'missed';

  return (
    <article className={`review-card card review-card--${status}`}>
      <header className="review-card__head">
        <div className="review-card__title">
          <p className="eyebrow">Question {question.index + 1}</p>
          <h3>{question.text}</h3>
        </div>
        {question.isCorrect ? (
          <Badge tone="success" icon={<Check size={14} aria-hidden="true" />}>
            +{formatNumber(question.pointsAwarded)} pts
          </Badge>
        ) : question.selectedIndex !== null ? (
          <Badge tone="danger" icon={<X size={14} aria-hidden="true" />}>
            Incorrect
          </Badge>
        ) : (
          <Badge tone="warning">No answer</Badge>
        )}
      </header>

      <ul className="review-options">
        {question.options.map((option, index) => {
          const isCorrect = index === question.correctIndex;
          const isPicked = index === question.selectedIndex;
          return (
            <li
              key={index}
              className={`review-option${isCorrect ? ' is-correct' : ''}${
                isPicked && !isCorrect ? ' is-wrong' : ''
              }`}
            >
              <span className={`option-btn__letter option-letter--${index}`} aria-hidden="true">
                {optionLetter(index)}
              </span>
              <span className="review-option__text">{option}</span>
              <span className="review-option__tags">
                {isPicked && isCorrect && (
                  <Badge tone="success" icon={<Check size={13} aria-hidden="true" />}>
                    Your answer · Correct
                  </Badge>
                )}
                {isPicked && !isCorrect && (
                  <Badge tone="danger" icon={<X size={13} aria-hidden="true" />}>
                    Your answer
                  </Badge>
                )}
                {isCorrect && !isPicked && (
                  <Badge tone="success" icon={<Check size={13} aria-hidden="true" />}>
                    Correct answer
                  </Badge>
                )}
              </span>
            </li>
          );
        })}
      </ul>

      <footer className="review-card__foot">
        <span>
          <Clock size={14} aria-hidden="true" />
          {question.responseTimeMs !== null
            ? `Answered in ${formatResponseTime(question.responseTimeMs)}`
            : 'Not answered'}
        </span>
        <span>
          <Sparkles size={14} aria-hidden="true" />
          {formatNumber(question.pointsAwarded)} pts awarded
        </span>
      </footer>
    </article>
  );
}

/* ------------------------------ Main view -------------------------------- */

export function FinishedView({
  code,
  summary,
  youId,
  isHost,
  standalone = false,
  persistent = false,
  reopening = false,
  onReopen,
  onStopRoom,
}: FinishedViewProps) {
  const { refreshProfile } = useAuth();
  const toast = useToast();

  const [restSummary, setRestSummary] = useState<FinishedSummary | null>(null);
  const [resultsLoading, setResultsLoading] = useState(!summary);
  const [resultsError, setResultsError] = useState<unknown>(null);
  const [notParticipant, setNotParticipant] = useState(false);
  const [resultsRetry, setResultsRetry] = useState(0);

  const [tab, setTab] = useState<FinishedTab>('board');

  const [review, setReview] = useState<MyReview | null>(null);
  const [reviewLoading, setReviewLoading] = useState(false);
  const [reviewError, setReviewError] = useState<unknown>(null);
  const [reviewRetry, setReviewRetry] = useState(0);

  const [allAnswers, setAllAnswers] = useState<AllAnswers | null>(null);
  const [allLoading, setAllLoading] = useState(false);
  const [allError, setAllError] = useState<unknown>(null);
  const [allRetry, setAllRetry] = useState(0);

  const rootRef = useRef<HTMLDivElement>(null);
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const activeSummary = summary ?? restSummary;
  const celebrationKey = activeSummary
    ? `${activeSummary.code}:${activeSummary.finishedAt}`
    : null;

  // Reload case: the socket can't rejoin a finished room, so fetch results over REST.
  useEffect(() => {
    if (summary) {
      setResultsLoading(false);
      return;
    }
    let cancelled = false;
    setResultsLoading(true);
    setResultsError(null);
    setNotParticipant(false);
    roomsApi
      .results(code)
      .then(({ results }) => {
        if (cancelled) return;
        setRestSummary(summaryFromResults(results));
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        if (isApiError(error) && error.code === 'NOT_A_PARTICIPANT') {
          setNotParticipant(true);
        } else {
          setResultsError(error);
        }
      })
      .finally(() => {
        if (!cancelled) setResultsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [code, summary, resultsRetry]);

  // Stats change when a game finishes — pull a fresh profile so header/hero stats stay true.
  useEffect(() => {
    if (!activeSummary) return;
    refreshProfile().catch(() => undefined);
  }, [activeSummary, refreshProfile]);

  // Celebrate once, toast once.
  const announcedRef = useRef(false);
  useEffect(() => {
    if (!activeSummary || announcedRef.current) return;
    announcedRef.current = true;

    const winners = activeSummary.winners;
    const iWon = Boolean(youId && winners.some((winner) => winner.userId === youId));
    const shouldCelebrate = winners.length > 0 && (isHost || iWon);

    if (shouldCelebrate) {
      const storageKey = `quiz-arena.confetti.${code}`;
      let alreadyFired = false;
      try {
        alreadyFired = sessionStorage.getItem(storageKey) === '1';
      } catch {
        alreadyFired = false;
      }
      if (!alreadyFired) {
        try {
          sessionStorage.setItem(storageKey, '1');
        } catch {
          // ignore storage failures — the confetti still fires once per mount
        }
        window.setTimeout(() => fireConfetti({ x: 0.5, y: 0.3 }), 140);
        window.setTimeout(() => fireConfetti({ x: 0.22, y: 0.45 }), 460);
        window.setTimeout(() => fireConfetti({ x: 0.78, y: 0.45 }), 620);
      }
    }

    if (!standalone) {
      if (iWon) {
        toast.success(
          winners.length > 1 ? 'You tied for first place! 🏆' : 'You won the quiz! 🏆',
        );
      } else if (isHost) {
        toast.info('Game over — the final results are in.');
      } else {
        toast.info('Game over! Final results are in.');
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeSummary]);

  const canReviewSelf =
    !isHost ||
    Boolean(activeSummary && youId && activeSummary.leaderboard.some((entry) => entry.userId === youId));
  const reviewWanted = tab === 'review' && canReviewSelf && Boolean(activeSummary);
  useEffect(() => {
    if (!reviewWanted || review) return;
    let cancelled = false;
    setReviewLoading(true);
    setReviewError(null);
    roomsApi
      .myAnswers(code)
      .then(({ review: data }) => {
        if (!cancelled) setReview(data);
      })
      .catch((error: unknown) => {
        if (!cancelled) setReviewError(error);
      })
      .finally(() => {
        if (!cancelled) setReviewLoading(false);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reviewWanted, reviewRetry, code]);

  const allWanted = tab === 'all' && isHost && Boolean(activeSummary);
  useEffect(() => {
    if (!allWanted || allAnswers) return;
    let cancelled = false;
    setAllLoading(true);
    setAllError(null);
    roomsApi
      .allAnswers(code)
      .then(({ answers }) => {
        if (!cancelled) setAllAnswers(answers);
      })
      .catch((error: unknown) => {
        if (!cancelled) setAllError(error);
      })
      .finally(() => {
        if (!cancelled) setAllLoading(false);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [allWanted, allRetry, code]);

  // Winner moment: card, crown/avatar and score land with anime.js; board rows follow.
  useEffect(() => {
    if (!celebrationKey) return;
    const root = rootRef.current;
    if (!root) return;
    const card = root.querySelector<HTMLElement>('.winner-card');
    const crown = root.querySelector<HTMLElement>('.winner-card__crown svg');
    const tieIcon = root.querySelector<HTMLElement>('.winner-card__tie-icon svg');
    const avatar = root.querySelector<HTMLElement>('.winner-card__person .avatar');
    const tieCards = Array.from(root.querySelectorAll<HTMLElement>('.winner-tie-card'));
    const boardCard = root.querySelector<HTMLElement>('.finished-board__card');
    const boardRows = Array.from(
      root.querySelectorAll<HTMLElement>('.finished-board .leaderboard__row'),
    );
    const animations = [
      enter(card, { y: 18, duration: 420, ease: 'outCubic' }),
      pop(crown ?? tieIcon, { scaleFrom: 0.35, duration: 620, delay: 120, ease: 'outBack' }),
      pop(avatar, { scaleFrom: 0.75, duration: 520, delay: 120, ease: 'outBack' }),
      enter(tieCards, { y: 12, duration: 360, step: 55, delay: 140, ease: 'outCubic' }),
      enter(boardCard, { y: 14, duration: 380, delay: 100, ease: 'outCubic' }),
      enter(boardRows, { y: 8, duration: 320, step: 30, delay: 190, ease: 'outCubic' }),
    ];
    return () => animations.forEach(cancelAnimation);
  }, [celebrationKey]);

  // ---- Not ready yet: loading / errors / not a participant ----
  if (!activeSummary) {
    if (resultsLoading) {
      return (
        <div className="finished">
          <div className="tab-loading card" role="status">
            <Spinner size={28} />
            <p>Loading final results…</p>
          </div>
        </div>
      );
    }
    if (notParticipant) {
      return (
        <RoomMessage
          tone="warning"
          icon={<UserX size={28} aria-hidden="true" />}
          title="You weren’t in this game"
          subtitle={`Room ${code} has finished. Only its host and the players who took part can open the results.`}
          actions={
            <>
              <Link to="/quizzes" className="btn btn-primary btn-lg">
                Browse quizzes
              </Link>
              <Link to="/" className="btn btn-secondary btn-lg">
                Back home
              </Link>
            </>
          }
        />
      );
    }
    return (
      <RoomMessage
        tone="danger"
        icon={<Trophy size={28} aria-hidden="true" />}
        title="Could not load the results"
        subtitle={describeError(resultsError)}
        actions={
          <button
            type="button"
            className="btn btn-primary btn-lg"
            onClick={() => setResultsRetry((value) => value + 1)}
          >
            <RefreshCw size={17} aria-hidden="true" />
            Try again
          </button>
        }
      />
    );
  }

  const leaderboard = activeSummary.leaderboard;
  const selfEntry = youId ? leaderboard.find((entry) => entry.userId === youId) ?? null : null;

  const tabs: { id: FinishedTab; label: string; icon: typeof Trophy }[] = [
    { id: 'board', label: 'Leaderboard', icon: Trophy },
    ...(canReviewSelf ? [{ id: 'review' as FinishedTab, label: 'Your answers', icon: ListChecks }] : []),
    ...(isHost ? [{ id: 'all' as FinishedTab, label: 'All answers', icon: ClipboardList }] : []),
  ];

  const handleTabKeyDown = (event: ReactKeyboardEvent<HTMLButtonElement>, index: number) => {
    let nextIndex: number;
    switch (event.key) {
      case 'ArrowRight':
        nextIndex = (index + 1) % tabs.length;
        break;
      case 'ArrowLeft':
        nextIndex = (index - 1 + tabs.length) % tabs.length;
        break;
      case 'Home':
        nextIndex = 0;
        break;
      case 'End':
        nextIndex = tabs.length - 1;
        break;
      default:
        return;
    }
    event.preventDefault();
    const nextTab = tabs[nextIndex];
    if (!nextTab) return;
    setTab(nextTab.id);
    tabRefs.current[nextIndex]?.focus();
  };

  return (
    <div ref={rootRef} className="finished">
      <WinnerSpotlight summary={activeSummary} youId={youId} isHost={isHost} />

      <div className="finished-tabs" role="tablist" aria-label="Game results">
        {tabs.map(({ id, label, icon: Icon }, index) => (
          <button
            key={id}
            ref={(node) => {
              tabRefs.current[index] = node;
            }}
            type="button"
            role="tab"
            id={`finished-tab-${id}`}
            aria-selected={tab === id}
            aria-controls={`finished-panel-${id}`}
            tabIndex={tab === id ? 0 : -1}
            className={`finished-tabs__btn${tab === id ? ' is-active' : ''}`}
            onClick={() => setTab(id)}
            onKeyDown={(event) => handleTabKeyDown(event, index)}
          >
            <Icon size={17} aria-hidden="true" />
            {label}
          </button>
        ))}
      </div>

      {tab === 'board' && (
        <div
          className="finished-board"
          role="tabpanel"
          id="finished-panel-board"
          aria-labelledby="finished-tab-board"
        >
          <section className="card finished-board__card" aria-labelledby="final-board-title">
            <header className="card-head">
              <h2 id="final-board-title">
                <Trophy size={18} aria-hidden="true" />
                Final leaderboard
              </h2>
              <Badge tone="neutral">{pluralize(leaderboard.length, 'player')}</Badge>
            </header>
            <LeaderboardList
              entries={leaderboard}
              highlightId={youId}
              showPresence={false}
              emptyLabel="No players took part in this game."
            />
          </section>

          <aside className="finished-board__side">
            {selfEntry ? (
              <section className="card self-result">
                <p className="eyebrow">Your result</p>
                <div className="self-result__rank">{ordinal(selfEntry.rank)}</div>
                <p className="self-result__score">
                  <AnimatedNumber value={selfEntry.score} format={formatNumber} duration={900} delay={260} />{' '}
                  pts
                </p>
                <p className="self-result__detail">
                  Out of {pluralize(leaderboard.length, 'player')}
                  {isHost ? ' · you hosted this room' : ''}
                </p>
              </section>
            ) : isHost ? (
              <section className="card self-result self-result--host">
                <p className="eyebrow">Hosted by you</p>
                <div className="self-result__rank">Host</div>
                <p className="self-result__detail">
                  You ran the room — {pluralize(leaderboard.length, 'player')} played
                  {activeSummary.totalQuestions !== null
                    ? ` across ${pluralize(activeSummary.totalQuestions, 'question')}`
                    : ''}
                  .
                </p>
              </section>
            ) : null}

            <section className="card finished-cta">
              <h2>Keep the night going</h2>
              <p>Build your own quiz in minutes — or find one the community already loves.</p>
              <div className="finished-cta__actions">
                {isHost && persistent && onReopen && (
                  <button
                    type="button"
                    className="btn btn-primary btn-block"
                    onClick={() => void onReopen()}
                    disabled={reopening}
                  >
                    {reopening ? <Spinner size={16} /> : <RotateCcw size={16} aria-hidden="true" />}
                    {reopening ? 'Reopening…' : 'Play again in this room'}
                  </button>
                )}
                {isHost && persistent && onStopRoom && (
                  <button
                    type="button"
                    className="btn btn-danger btn-block"
                    onClick={onStopRoom}
                    disabled={reopening}
                  >
                    <Trash2 size={16} aria-hidden="true" />
                    Stop room
                  </button>
                )}
                <Link
                  to={isHost || !youId ? '/quizzes/new' : '/quizzes'}
                  className={`btn ${isHost && persistent && onReopen ? 'btn-secondary' : 'btn-primary'} btn-block`}
                >
                  {isHost || !youId ? 'Create a quiz' : 'Play another quiz'}
                </Link>
                {youId && (
                  <Link to="/history" className="btn btn-secondary btn-block">
                    View game history
                  </Link>
                )}
                <Link to="/" className="btn btn-ghost btn-block">
                  <Home size={16} aria-hidden="true" />
                  Back home
                </Link>
              </div>
            </section>
          </aside>
        </div>
      )}

      {tab === 'review' && canReviewSelf && (
        <div
          className="finished-panel"
          role="tabpanel"
          id="finished-panel-review"
          aria-labelledby="finished-tab-review"
        >
          {reviewLoading && !review ? (
            <div className="tab-loading card" role="status">
              <Spinner size={24} />
              <p>Loading your answers…</p>
            </div>
          ) : reviewError && !review ? (
            <Alert
              tone="error"
              title="Could not load your answers"
              action={
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => setReviewRetry((value) => value + 1)}
                >
                  Try again
                </button>
              }
            >
              {describeError(reviewError)}
            </Alert>
          ) : review ? (
            <div className="review">
              <section className="card review-summary">
                <div>
                  <p className="eyebrow">Your game</p>
                  <h2>{review.quizTitle}</h2>
                  <p className="muted">Finished {formatDateTime(review.finishedAt)}</p>
                </div>
                <div className="review-summary__stats">
                  <div>
                    <span>Score</span>
                    <strong>{formatNumber(review.score)}</strong>
                  </div>
                  <div>
                    <span>Rank</span>
                    <strong>{review.rank !== null ? ordinal(review.rank) : '—'}</strong>
                  </div>
                  <div>
                    <span>Correct</span>
                    <strong>
                      {review.questions.filter((question) => question.isCorrect).length} /{' '}
                      {review.questions.length}
                    </strong>
                  </div>
                </div>
              </section>

              <ol className="review-list">
                {review.questions.map((question) => (
                  <li key={question.questionId}>
                    <ReviewQuestionCard question={question} />
                  </li>
                ))}
              </ol>
            </div>
          ) : null}
        </div>
      )}

      {tab === 'all' && isHost && (
        <div
          className="finished-panel"
          role="tabpanel"
          id="finished-panel-all"
          aria-labelledby="finished-tab-all"
        >
          {allLoading && !allAnswers ? (
            <div className="tab-loading card" role="status">
              <Spinner size={24} />
              <p>Loading every answer…</p>
            </div>
          ) : allError && !allAnswers ? (
            <Alert
              tone="error"
              title="Could not load the answers"
              action={
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => setAllRetry((value) => value + 1)}
                >
                  Try again
                </button>
              }
            >
              {describeError(allError)}
            </Alert>
          ) : allAnswers ? (
            <div className="all-answers">
              <section className="card review-summary">
                <div>
                  <p className="eyebrow">Host review</p>
                  <h2>{allAnswers.quizTitle}</h2>
                  <p className="muted">Finished {formatDateTime(allAnswers.finishedAt)}</p>
                </div>
                <div className="review-summary__stats">
                  <div>
                    <span>Questions</span>
                    <strong>{allAnswers.questions.length}</strong>
                  </div>
                  <div>
                    <span>Responses</span>
                    <strong>
                      {allAnswers.questions.reduce((sum, question) => sum + question.answers.length, 0)}
                    </strong>
                  </div>
                </div>
              </section>

              <p className="hint all-answers__hint">
                Every answer each player locked in. Players who didn’t answer a question are left
                out of its list.
              </p>

              <ol className="review-list">
                {allAnswers.questions.map((question) => {
                  const correctOption = question.options[question.correctIndex] ?? '';
                  return (
                    <li key={question.questionId}>
                      <article className="review-card card">
                        <header className="review-card__head">
                          <div className="review-card__title">
                            <p className="eyebrow">
                              Question {question.index + 1} · {pluralize(question.answers.length, 'answer')}
                            </p>
                            <h3>{question.text}</h3>
                          </div>
                          <Badge tone="success" icon={<Check size={14} aria-hidden="true" />}>
                            {optionLetter(question.correctIndex)} — {correctOption}
                          </Badge>
                        </header>

                        {question.answers.length === 0 ? (
                          <p className="all-answers__empty">Nobody answered this question.</p>
                        ) : (
                          <>
                            <div className="reveal-table-wrap reveal-table-wrap--wide">
                              <table className="reveal-table">
                                <thead>
                                  <tr>
                                    <th scope="col">Player</th>
                                    <th scope="col">Answer</th>
                                    <th scope="col">Result</th>
                                    <th scope="col" className="reveal-table__num">
                                      Points
                                    </th>
                                    <th scope="col" className="reveal-table__num">
                                      Time
                                    </th>
                                  </tr>
                                </thead>
                                <tbody>
                                  {question.answers.map((answer) => (
                                    <tr
                                      key={answer.userId}
                                      className={answer.userId === youId ? 'is-me' : ''}
                                    >
                                      <td>
                                        <span className="reveal-player">
                                          <Avatar
                                            username={answer.username ?? 'Player'}
                                            seed={answer.userId}
                                            size={28}
                                          />
                                          <span className="reveal-player__name">
                                            {answer.username ?? 'Unknown player'}
                                          </span>
                                        </span>
                                      </td>
                                      <td>
                                        <span
                                          className={`pick-pill${
                                            answer.isCorrect
                                              ? ' pick-pill--correct'
                                              : ' pick-pill--wrong'
                                          }`}
                                        >
                                          {optionLetter(answer.selectedIndex)}
                                        </span>{' '}
                                        <span className="all-answers__choice">
                                          {question.options[answer.selectedIndex] ?? ''}
                                        </span>
                                      </td>
                                      <td>
                                        {answer.isCorrect ? (
                                          <Badge
                                            tone="success"
                                            icon={<Check size={13} aria-hidden="true" />}
                                          >
                                            Correct
                                          </Badge>
                                        ) : (
                                          <Badge
                                            tone="danger"
                                            icon={<X size={13} aria-hidden="true" />}
                                          >
                                            Wrong
                                          </Badge>
                                        )}
                                      </td>
                                      <td className="reveal-table__num">
                                        <strong>
                                          {answer.isCorrect
                                            ? `+${formatNumber(answer.pointsAwarded)}`
                                            : '0'}
                                        </strong>
                                      </td>
                                      <td className="reveal-table__num reveal-table__time">
                                        {formatResponseTime(answer.responseTimeMs)}
                                      </td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>

                            <ResultCards
                              label={`Question ${question.index + 1} answers`}
                              emptyLabel="Nobody answered this question."
                              entries={question.answers.map((answer) => ({
                                userId: answer.userId,
                                username: answer.username ?? 'Unknown player',
                                isMe: answer.userId === youId,
                                selectedIndex: answer.selectedIndex,
                                selectedText: question.options[answer.selectedIndex] ?? '',
                                isCorrect: answer.isCorrect,
                                answered: true,
                                pointsAwarded: answer.pointsAwarded,
                                responseTimeMs: answer.responseTimeMs,
                              }))}
                            />
                          </>
                        )}
                      </article>
                    </li>
                  );
                })}
              </ol>
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
}
