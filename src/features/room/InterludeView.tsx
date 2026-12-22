import { useEffect, useRef } from 'react';
import { Check, Sparkles, Trophy, X, Zap } from 'lucide-react';
import { AnimatedNumber } from '../../components/ui/AnimatedNumber';
import { Avatar } from '../../components/ui/Avatar';
import { Badge } from '../../components/ui/Badge';
import { Spinner } from '../../components/ui/Spinner';
import { useCountdown } from '../../hooks/useCountdown';
import {
  formatNumber,
  formatResponseTime,
  optionLetter,
} from '../../lib/format';
import { cancelAnimation, enter, pop } from '../../lib/motion';
import { LeaderboardList } from './Leaderboard';
import { ResultCards } from './ResultCards';
import type { RoomGameState } from './roomReducer';

interface InterludeViewProps {
  state: RoomGameState;
}

export function InterludeView({ state }: InterludeViewProps) {
  const interlude = state.interlude;
  const remainingMs = useCountdown(interlude?.endsAtMs ?? null, state.clockOffsetMs);
  const rootRef = useRef<HTMLDivElement>(null);
  const result = state.lastResult;
  const resultKey = result ? `${result.index}:${result.players.length}` : `waiting:${interlude?.index ?? -2}`;

  // Three-beat reveal with anime.js: card → correct answer → per-player rows, then standings.
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const card = root.querySelector<HTMLElement>('.interlude-card');
    const answer = root.querySelector<HTMLElement>('.reveal-answer');
    const self = root.querySelector<HTMLElement>('.reveal-self');
    const nextUp = root.querySelector<HTMLElement>('.next-up');
    const compact = window.matchMedia('(max-width: 640px)').matches;
    const rows = compact
      ? Array.from(root.querySelectorAll<HTMLElement>('.result-card'))
      : Array.from(root.querySelectorAll<HTMLElement>('.reveal-table tbody tr'));
    const boardRows = Array.from(root.querySelectorAll<HTMLElement>('.leaderboard__row'));
    const animations = [
      enter(card, { y: 16, duration: 360, ease: 'outCubic' }),
      pop(nextUp, { scaleFrom: 0.85, duration: 420, delay: 60, ease: 'outBack' }),
      pop(answer, { scaleFrom: 0.88, duration: 460, delay: 80, ease: 'outBack' }),
      enter(self, { y: 10, duration: 320, delay: 110, ease: 'outCubic' }),
      enter(rows, { y: 10, duration: 300, step: 35, delay: compact ? 150 : 130, ease: 'outCubic' }),
      enter(boardRows, { y: 8, duration: 300, step: 30, delay: 190, ease: 'outCubic' }),
    ];
    return () => animations.forEach(cancelAnimation);
  }, [resultKey]);

  if (!interlude) return null;

  const isPlayer = state.players.some((player) => player.userId === state.you.id);
  const selfResult = result?.players.find((player) => player.userId === state.you.id) ?? null;
  const totalMs = Math.max(0, state.settings.interludeSec * 1000);
  const hasTimer = interlude.endsAtMs !== null && totalMs > 0;
  const ratio = hasTimer ? Math.min(1, Math.max(0, remainingMs / totalMs)) : 1;
  const secondsLeft = Math.max(0, Math.ceil(remainingMs / 1000));
  const questionNumber = Math.max(0, (result?.index ?? interlude.index) + 1);
  const totalQuestions = result?.total ?? interlude.total;

  const correctCount = result ? result.players.filter((player) => player.isCorrect).length : 0;
  const playerCount = result?.players.length ?? 0;

  let mood: 'good' | 'bad' | 'missed' | 'neutral' = 'neutral';
  if (selfResult) {
    mood = selfResult.isCorrect ? 'good' : selfResult.answered ? 'bad' : 'missed';
  }

  let heading: string;
  let sub: string;
  if (!result) {
    if (interlude.index < 0) {
      heading = 'Get ready!';
      sub = 'The first question is about to appear on every screen.';
    } else {
      heading = `Question ${questionNumber} of ${totalQuestions} complete`;
      sub = interlude.isFinal
        ? 'That was the last question — final scores are being tallied.'
        : 'Scores are in. The next question starts in a moment.';
    }
  } else if (selfResult) {
    if (selfResult.isCorrect) {
      heading = `Correct! +${formatNumber(selfResult.pointsAwarded)} pts`;
      sub = `${selfResult.responseTimeMs !== null ? `Answered in ${formatResponseTime(selfResult.responseTimeMs)}. ` : ''}Nice — that’s ${formatNumber(selfResult.score)} points total so far.`;
    } else if (selfResult.answered) {
      heading = 'Not this time';
      sub =
        selfResult.selectedIndex !== null
          ? `You picked ${optionLetter(selfResult.selectedIndex)}, but the correct answer was ${optionLetter(result.correctIndex)} — ${result.correctOption}.`
          : `The correct answer was ${optionLetter(result.correctIndex)} — ${result.correctOption}.`;
    } else {
      heading = 'Time ran out';
      sub = `No answer recorded. The correct answer was ${optionLetter(result.correctIndex)} — ${result.correctOption}.`;
    }
  } else {
    heading = `Question ${questionNumber} results`;
    sub = `${correctCount} of ${playerCount} ${playerCount === 1 ? 'player' : 'players'} answered correctly.`;
  }

  const nextLabel = interlude.isFinal ? 'Final scores in' : 'Next question in';
  const eyebrow = result
    ? `Question ${questionNumber} of ${totalQuestions} · Answer reveal`
    : interlude.index < 0
      ? 'Game starting'
      : `Question ${questionNumber} of ${totalQuestions} complete`;

  return (
    <div ref={rootRef} className="interlude">
      <div className="interlude-grid">
        <div className="interlude-main">
          <section className={`interlude-card card interlude-card--${mood}`}>
            <div className="interlude-card__head">
              <div className="interlude-card__copy">
                <p className="eyebrow">{eyebrow}</p>
                <h1 className="interlude-card__title">{heading}</h1>
                <p className="interlude-card__sub">{sub}</p>
              </div>
              {hasTimer ? (
                <div
                  className={`next-up${secondsLeft <= 3 ? ' next-up--urgent' : ''}`}
                  role="timer"
                  aria-label={`${nextLabel} ${secondsLeft} seconds`}
                >
                  <span className="next-up__label">{nextLabel}</span>
                  <span className="next-up__time">
                    {secondsLeft}
                    <small>s</small>
                  </span>
                </div>
              ) : (
                <div className="next-up next-up--pending" role="status">
                  <Spinner size={18} />
                  <span className="next-up__label">
                    {interlude.isFinal
                      ? 'Calculating final scores…'
                      : interlude.index < 0
                        ? 'Starting first question…'
                        : 'Next question starting…'}
                  </span>
                </div>
              )}
            </div>

            {hasTimer && (
              <div
                className="timer-bar timer-bar--interlude"
                role="progressbar"
                aria-label="Time until the next question"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(ratio * 100)}
              >
                <span className="timer-bar__fill" style={{ width: `${ratio * 100}%` }} />
              </div>
            )}

            {!result ? (
              <div className="interlude-waiting">
                <span className="interlude-waiting__icon" aria-hidden="true">
                  {interlude.index < 0 ? <Zap size={28} /> : <Sparkles size={28} />}
                </span>
                <div>
                  <strong>
                    {interlude.index < 0
                      ? 'The quiz is starting'
                      : interlude.isFinal
                        ? 'Final scores coming up'
                        : 'Next question coming up'}
                  </strong>
                  <p>
                    {interlude.isFinal
                      ? 'The podium is moments away — stay on this screen.'
                      : 'Keep your eyes on the screen. Questions appear for everyone at the same instant.'}
                  </p>
                </div>
              </div>
            ) : (
              <>
                <div className="reveal-grid">
                  <div className="reveal-answer">
                    <span className="reveal-answer__label">Correct answer</span>
                    <div className="reveal-answer__value">
                      <span
                        className={`option-btn__letter option-letter--${result.correctIndex}`}
                        aria-hidden="true"
                      >
                        {optionLetter(result.correctIndex)}
                      </span>
                      <strong>{result.correctOption}</strong>
                    </div>
                  </div>

                  {isPlayer && selfResult ? (
                    <div className={`reveal-self reveal-self--${mood}`}>
                      <div>
                        <span className="reveal-self__label">Your answer</span>
                        <strong>
                          {selfResult.answered && selfResult.selectedIndex !== null
                            ? `${optionLetter(selfResult.selectedIndex)} — ${
                                selfResult.isCorrect ? 'Correct' : 'Incorrect'
                              }`
                            : 'No answer'}
                        </strong>
                      </div>
                      <div className="reveal-self__stats">
                        <span>
                          <strong>
                            <AnimatedNumber
                              value={selfResult.pointsAwarded}
                              prefix="+"
                              duration={640}
                              delay={180}
                            />
                          </strong>{' '}
                          pts
                        </span>
                        <span>{formatResponseTime(selfResult.responseTimeMs)}</span>
                      </div>
                    </div>
                  ) : (
                    <div className="reveal-self reveal-self--host">
                      <div>
                        <span className="reveal-self__label">This question</span>
                        <strong>
                          {correctCount} of {playerCount} {playerCount === 1 ? 'player' : 'players'} correct
                        </strong>
                      </div>
                    </div>
                  )}
                </div>

                <div className="reveal-table-wrap reveal-table-wrap--wide">
                  <table className="reveal-table">
                    <thead>
                      <tr>
                        <th scope="col">Player</th>
                        <th scope="col">Pick</th>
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
                      {result.players.map((player) => {
                        const isMe = player.userId === state.you.id;
                        return (
                          <tr key={player.userId} className={isMe ? 'is-me' : ''}>
                            <td>
                              <span className="reveal-player">
                                <Avatar username={player.username} seed={player.userId} size={28} />
                                <span className="reveal-player__name">{player.username}</span>
                                {isMe && <Badge tone="primary">You</Badge>}
                              </span>
                            </td>
                            <td>
                              {player.selectedIndex !== null ? (
                                <span
                                  className={`pick-pill${
                                    player.isCorrect ? ' pick-pill--correct' : ' pick-pill--wrong'
                                  }`}
                                >
                                  {optionLetter(player.selectedIndex)}
                                </span>
                              ) : (
                                <span className="muted">—</span>
                              )}
                            </td>
                            <td>
                              {player.isCorrect ? (
                                <Badge tone="success" icon={<Check size={13} aria-hidden="true" />}>
                                  Correct
                                </Badge>
                              ) : player.answered ? (
                                <Badge tone="danger" icon={<X size={13} aria-hidden="true" />}>
                                  Wrong
                                </Badge>
                              ) : (
                                <Badge tone="neutral">No answer</Badge>
                              )}
                            </td>
                            <td className="reveal-table__num">
                              <strong>
                                {player.isCorrect ? `+${formatNumber(player.pointsAwarded)}` : '0'}
                              </strong>
                            </td>
                            <td className="reveal-table__num reveal-table__time">
                              {formatResponseTime(player.responseTimeMs)}
                            </td>
                          </tr>
                        );
                      })}
                      {result.players.length === 0 && (
                        <tr>
                          <td colSpan={5} className="reveal-table__empty">
                            No players were in this round.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>

                <ResultCards
                  entries={result.players.map((player) => ({
                    userId: player.userId,
                    username: player.username,
                    isMe: player.userId === state.you.id,
                    selectedIndex: player.selectedIndex,
                    selectedText:
                      player.selectedIndex !== null
                        ? (state.lastOptions?.[player.selectedIndex] ??
                          (player.isCorrect ? result.correctOption : null))
                        : null,
                    isCorrect: player.isCorrect,
                    answered: player.answered,
                    pointsAwarded: player.pointsAwarded,
                    responseTimeMs: player.responseTimeMs,
                  }))}
                  emptyLabel="No players were in this round."
                />
              </>
            )}
          </section>
        </div>

        <aside className="interlude-side">
          <section className="card leaderboard-card" aria-labelledby="interlude-board-title">
            <header className="card-head">
              <h2 id="interlude-board-title">
                <Trophy size={18} aria-hidden="true" />
                Leaderboard
              </h2>
              <Badge tone="neutral">
                {result ? `After question ${questionNumber}` : 'Live'}
              </Badge>
            </header>
            <LeaderboardList
              entries={state.leaderboard}
              highlightId={state.you.id}
              emptyLabel="No players on the board yet."
            />
            {interlude.isFinal && (
              <p className="hint leaderboard-card__hint">
                That was the final question. The winner is crowned when the timer above hits zero.
              </p>
            )}
          </section>
        </aside>
      </div>
    </div>
  );
}
