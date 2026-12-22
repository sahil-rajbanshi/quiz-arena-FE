import {
  useEffect,
  useRef,
  useState,
  type Dispatch,
} from 'react';
import {
  Check,
  Clock3,
  Eye,
  Lock,
  Sparkles,
  Users,
} from 'lucide-react';
import { AnimatedNumber } from '../../components/ui/AnimatedNumber';
import { Alert } from '../../components/ui/Alert';
import { Badge } from '../../components/ui/Badge';
import { Spinner } from '../../components/ui/Spinner';
import { useCountdown } from '../../hooks/useCountdown';
import { formatNumber, optionLetter, potentialPoints } from '../../lib/format';
import { cancelAnimation, enter, pop } from '../../lib/motion';
import type {
  AckResponse,
  AnswerSubmitData,
} from '../../types/socket';
import type { OpenQuestion, RoomAction, RoomGameState } from './roomReducer';

interface QuestionViewProps {
  question: OpenQuestion;
  state: RoomGameState;
  submitAnswer: (
    questionId: string,
    selectedIndex: number,
  ) => Promise<AckResponse<AnswerSubmitData>>;
  dispatch: Dispatch<RoomAction>;
  /** True while the socket is disconnected; submitting is paused until it returns. */
  offline?: boolean;
}

const KEY_TO_OPTION: Record<string, number> = {
  '1': 0,
  '2': 1,
  '3': 2,
  '4': 3,
  a: 0,
  b: 1,
  c: 2,
  d: 3,
};

type TimerTone = 'calm' | 'warn' | 'danger' | 'done';

function timerTone(ratio: number, timedOut: boolean): TimerTone {
  if (timedOut) return 'done';
  if (ratio <= 0.18) return 'danger';
  if (ratio <= 0.45) return 'warn';
  return 'calm';
}

/** Keep the lock-in button compact when the chosen answer is long. */
function shortOption(text: string, max = 22): string {
  const trimmed = text.trim();
  if (trimmed.length <= max) return trimmed;
  return `${trimmed.slice(0, max - 1).trimEnd()}…`;
}

export function QuestionView({ question, state, submitAnswer, dispatch, offline = false }: QuestionViewProps) {
  const isPlayer = state.players.some((player) => player.userId === state.you.id);
  const answered = state.answered;
  const remainingMs = useCountdown(question.endsAtMs, state.clockOffsetMs);
  const limitMs = Math.max(1, question.timeLimitSec * 1000);
  const ratio = Math.min(1, Math.max(0, remainingMs / limitMs));
  const timedOut = remainingMs <= 0;
  const tone = timerTone(ratio, timedOut);
  const secondsLeft = Math.max(0, Math.ceil(remainingMs / 1000));

  const [selected, setSelected] = useState<number | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const prevToneRef = useRef<TimerTone>('calm');

  // Fresh question → fresh local selection and notices.
  useEffect(() => {
    setSelected(null);
    setSubmitting(false);
    setNotice(null);
  }, [question.id]);

  const canPick = isPlayer && !answered && !submitting && !timedOut && !offline;
  const elapsedMs = Math.max(0, limitMs - remainingMs);
  const estimate = potentialPoints(question.points, question.timeLimitSec, elapsedMs);

  const selectedRef = useRef(selected);
  selectedRef.current = selected;
  const remainingRef = useRef(remainingMs);
  remainingRef.current = remainingMs;
  const answeredRef = useRef(answered);
  answeredRef.current = answered;
  const submittingRef = useRef(false);
  const submitRef = useRef<() => void>(() => undefined);

  const handleSubmit = async () => {
    const choice = selectedRef.current;
    if (
      !isPlayer ||
      answered ||
      submittingRef.current ||
      timedOut ||
      offline ||
      choice === null
    ) {
      return;
    }
    submittingRef.current = true;
    setSubmitting(true);
    setNotice(null);

    try {
      let result: AckResponse<AnswerSubmitData>;
      try {
        result = await submitAnswer(question.id, choice);
      } catch {
        result = {
          ok: false,
          error: {
            code: 'NETWORK_ERROR',
            message: 'Could not reach the server. Check your connection and try again.',
          },
        };
      }

      if (result.ok) {
        dispatch({ type: 'ANSWER_ACCEPTED', questionId: question.id, selectedIndex: choice });
      } else {
        const { code, message } = result.error;
        if (code === 'ALREADY_ANSWERED') {
          dispatch({
            type: 'ANSWER_ALREADY_RECORDED',
            questionId: question.id,
            selectedIndex: choice,
          });
        } else if (code === 'QUESTION_CLOSED' || code === 'ANSWER_TOO_LATE') {
          setNotice('Time is up! Waiting for the answer reveal…');
        } else if (code === 'QUESTION_MISMATCH' || code === 'GAME_NOT_ACTIVE') {
          setNotice('This question already moved on — hold tight for the next one.');
        } else if (code === 'RATE_LIMITED') {
          setNotice('You’re answering a little too fast. Wait a second, then try again.');
        } else if (code === 'OFFLINE') {
          setNotice('You’re offline. Hold on while we reconnect, then lock in your answer.');
        } else {
          setNotice(message || 'Could not submit your answer. Please try again.');
        }
      }
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };
  submitRef.current = () => {
    void handleSubmit();
  };

  // Keyboard shortcuts: 1–4 / A–D to pick, Enter to lock in.
  // Scoped so they never fire while typing, while a dialog is open, or on top
  // of another interactive control (Enter on a button keeps its native action).
  useEffect(() => {
    if (!isPlayer) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey || event.isComposing) return;
      const target = event.target instanceof HTMLElement ? event.target : null;
      if (
        target &&
        (['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) || target.isContentEditable)
      ) {
        return;
      }
      // Any open modal (leave, cancel, confirmations) owns the keyboard.
      if (document.querySelector('[role="dialog"]')) return;

      const interactiveSelector =
        'button, a, [role="button"], [role="link"], [role="tab"], summary, [contenteditable="true"]';
      const interactive = target?.closest<HTMLElement>(interactiveSelector) ?? null;
      const key = event.key.toLowerCase();

      if (key === 'enter') {
        if (interactive) {
          // The submit button handles its own Enter (native click); any other
          // control outside this question keeps its own keyboard behaviour.
          if (interactive.closest('.question-actions__submit')) return;
          if (!rootRef.current?.contains(interactive)) return;
        }
        if (
          selectedRef.current !== null &&
          !answeredRef.current &&
          !submittingRef.current
        ) {
          // Focus may still sit on a picked option after a click/Tab: Enter
          // locks in instead of re-selecting it. With no pick yet, Enter on an
          // option keeps its native behaviour and selects that option.
          event.preventDefault();
          submitRef.current();
        }
        return;
      }

      // Letter/number shortcuts only when focus is on the page or inside this question.
      if (interactive && !rootRef.current?.contains(interactive)) return;
      const index = KEY_TO_OPTION[key];
      if (
        index !== undefined &&
        index < question.options.length &&
        !answeredRef.current &&
        !submittingRef.current &&
        remainingRef.current > 0 &&
        !offline
      ) {
        setSelected(index);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isPlayer, question.options.length, offline]);

  // New question: card, options and countdown ease in together.
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const card = root.querySelector<HTMLElement>('.question-card');
    const options = Array.from(
      root.querySelectorAll<HTMLElement>('.option-btn:not(.option-btn--readonly)'),
    );
    const countdown = root.querySelector<HTMLElement>('.countdown');
    const animations = [
      enter(card, { y: 16, duration: 360, ease: 'outCubic' }),
      enter(options, { y: 12, duration: 320, step: 55, delay: 90, ease: 'outCubic' }),
      pop(countdown, { scaleFrom: 0.8, duration: 460, delay: 60, ease: 'outBack' }),
    ];
    return () => animations.forEach(cancelAnimation);
  }, [question.id]);

  // Lock-in confirmation springs in; the answer pill pulses as others lock in.
  useEffect(() => {
    if (!answered) return;
    const root = rootRef.current;
    if (!root) return;
    const locked = root.querySelector<HTMLElement>('.answer-locked');
    const icon = root.querySelector<HTMLElement>('.answer-locked__icon');
    const animations = [
      enter(locked, { y: 10, duration: 300, scaleFrom: 0.96, ease: 'outCubic' }),
      pop(icon, { scaleFrom: 0.4, duration: 420, ease: 'outBack' }),
    ];
    return () => animations.forEach(cancelAnimation);
  }, [answered, question.id]);

  const answerCount = state.answerCount;
  const answeredCount = answerCount?.answered ?? 0;

  useEffect(() => {
    if (answeredCount <= 0) return;
    const pill = rootRef.current?.querySelector<HTMLElement>('.answer-count-pill');
    const animation = pop(pill, { scaleFrom: 0.94, duration: 220, ease: 'outQuad' });
    return () => cancelAnimation(animation);
  }, [answeredCount]);

  // Timer crossing into the warning/danger zone gets one calm pulse (no flashing).
  useEffect(() => {
    const previous = prevToneRef.current;
    prevToneRef.current = tone;
    if (previous === tone) return;
    if (tone !== 'warn' && tone !== 'danger') return;
    const countdown = rootRef.current?.querySelector<HTMLElement>('.countdown');
    const animation = pop(countdown, { scaleFrom: 1.12, duration: 360, ease: 'outBack' });
    return () => cancelAnimation(animation);
  }, [tone, question.id]);
  const connectedPlayers = state.players.filter((player) => player.connected).length;
  const totalCount = answerCount?.total ?? connectedPlayers;
  const displayNotice =
    notice ??
    (timedOut && !answered
      ? isPlayer
        ? 'Time’s up! Waiting for the answer reveal…'
        : 'Time’s up — revealing the answer…'
      : null);

  return (
    <div
      ref={rootRef}
      className={`question-view${timedOut && !answered ? ' is-timeup' : ''}`}
    >
      <div className="question-view__top">
        <div className="question-progress">
          <p className="eyebrow">
            Question {question.index + 1} <span>of {question.total}</span>
          </p>
          <div className="progress-dots" aria-hidden="true">
            {Array.from({ length: question.total }, (_, index) => (
              <span
                key={index}
                className={`progress-dots__dot${
                  index < question.index
                    ? ' is-done'
                    : index === question.index
                      ? ' is-current'
                      : ''
                }`}
              />
            ))}
          </div>
        </div>
        <div className="question-view__meta">
          {!isPlayer && (
            <Badge tone="primary" icon={<Eye size={13} aria-hidden="true" />}>
              Host view
            </Badge>
          )}
          <Badge tone="accent" icon={<Sparkles size={13} aria-hidden="true" />}>
            {formatNumber(question.points)} pts
          </Badge>
          <Badge tone="neutral" icon={<Clock3 size={13} aria-hidden="true" />}>
            {question.timeLimitSec}s limit
          </Badge>
        </div>
      </div>

      <section className={`question-card card question-card--${tone}`} aria-labelledby="question-text">
        <div className="question-card__head">
          <h1 className="question-card__text" id="question-text">
            {question.text}
          </h1>
          <div
            className={`countdown countdown--${tone}`}
            role="timer"
            aria-label={`${secondsLeft} seconds remaining`}
          >
            <span className="countdown__num">{secondsLeft}</span>
            <span className="countdown__unit">sec</span>
          </div>
        </div>

        <div
          className="timer-bar"
          role="progressbar"
          aria-label="Time remaining"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(ratio * 100)}
        >
          <span
            className={`timer-bar__fill timer-bar__fill--${tone}`}
            style={{ width: `${ratio * 100}%` }}
          />
        </div>

        {isPlayer ? (
          <>
            {!answered && (
              <div className="options-grid" role="group" aria-label="Answer options">
                {question.options.map((option, index) => {
                  const isSelected = selected === index;
                  const locked = state.answered;
                  const lockedSelected = locked && state.selectedIndex === index;
                  const disabled = locked || submitting || timedOut || offline;
                  return (
                    <button
                      key={index}
                      type="button"
                      className={`option-btn${isSelected ? ' is-selected' : ''}${
                        locked ? ' is-locked' : ''
                      }${lockedSelected ? ' is-chosen' : ''}${
                        locked && !lockedSelected ? ' is-dimmed' : ''
                      }`}
                      onClick={(event) => {
                        if (!canPick) return;
                        setSelected(index);
                        setNotice(null);
                        pop(event.currentTarget, {
                          scaleFrom: 0.96,
                          duration: 220,
                          ease: 'outBack',
                        });
                      }}
                      disabled={disabled}
                      aria-pressed={isSelected}
                      aria-keyshortcuts={`${optionLetter(index)} ${index + 1}`}
                    >
                      <span className={`option-btn__letter option-letter--${index}`}>
                        {optionLetter(index)}
                      </span>
                      <span className="option-btn__text">{option}</span>
                      {isSelected && !locked && (
                        <span className="option-btn__state" aria-hidden="true">
                          Selected
                        </span>
                      )}
                      {lockedSelected && (
                        <Check size={20} className="option-btn__check" aria-hidden="true" />
                      )}
                    </button>
                  );
                })}
              </div>
            )}

            <div className="question-card__footer">
              {answered ? (
                <div className="answer-locked" role="status">
                  <span className="answer-locked__icon" aria-hidden="true">
                    <Check size={19} />
                  </span>
                  <div className="answer-locked__copy">
                    <strong>Answer locked in</strong>
                    <span>
                      {state.selectedIndex !== null
                        ? `You chose ${optionLetter(state.selectedIndex)} — ${question.options[state.selectedIndex] ?? ''}`
                        : 'Your answer is recorded. Waiting for the reveal…'}
                    </span>
                  </div>
                  <span className="answer-count-pill">
                    <Users size={14} aria-hidden="true" />
                    {answerCount
                      ? `${answerCount.answered} of ${answerCount.total} locked in`
                      : 'Waiting for others…'}
                  </span>
                </div>
              ) : (
                <>
                  {displayNotice && (
                    <Alert tone={timedOut ? 'warning' : 'error'} title={undefined}>
                      {displayNotice}
                    </Alert>
                  )}
                  <div className="question-actions">
                    <p className="question-actions__hint">
                      {selected === null
                        ? 'Pick an answer, then lock it in. Correct answers score more the faster you are.'
                        : `Selected ${optionLetter(selected)} — lock it in before the timer runs out.`}
                      <span className="question-actions__keys">
                        Keys: A–D or 1–4 to pick · Enter to lock in
                      </span>
                    </p>
                    <button
                      type="button"
                      className="btn btn-primary btn-lg question-actions__submit"
                      onClick={() => void handleSubmit()}
                      disabled={selected === null || submitting || timedOut || offline}
                      aria-keyshortcuts="Enter"
                    >
                      {submitting ? <Spinner size={18} /> : <Lock size={17} aria-hidden="true" />}
                      {submitting ? (
                        'Locking in…'
                      ) : timedOut ? (
                        'Time’s up'
                      ) : selected === null ? (
                        'Lock in answer'
                      ) : (
                        <>
                          <span>Lock in {optionLetter(selected)}</span>
                          <span className="question-actions__choice">
                            · {shortOption(question.options[selected] ?? '')}
                          </span>
                        </>
                      )}
                      {selected !== null && !timedOut && !submitting && !offline && (
                        <span className="btn__points">≈ {formatNumber(estimate)} pts</span>
                      )}
                    </button>
                  </div>
                  {offline && (
                    <p className="question-card__offline" role="status">
                      <Spinner size={14} /> Connection lost — reconnecting. Hold tight.
                    </p>
                  )}
                </>
              )}
            </div>
          </>
        ) : (
          <>
            <div className="host-watch">
              <p className="host-watch__note">
                <Eye size={16} aria-hidden="true" />
                Players answer on their own screens. The correct answer is revealed when the timer
                runs out — or as soon as everyone has locked in.
              </p>
              <div className="options-grid options-grid--readonly" aria-label="Answer options">
                {question.options.map((option, index) => (
                  <div key={index} className="option-btn option-btn--readonly">
                    <span className={`option-btn__letter option-letter--${index}`}>
                      {optionLetter(index)}
                    </span>
                    <span className="option-btn__text">{option}</span>
                  </div>
                ))}
              </div>
              <div className="host-watch__status">
                <div className="host-watch__count">
                  <strong>
                    <AnimatedNumber value={answeredCount} duration={420} />
                  </strong>
                  <span>
                    of {totalCount} {totalCount === 1 ? 'player' : 'players'} answered
                  </span>
                </div>
                <div
                  className="progress-bar"
                  role="progressbar"
                  aria-label="Players who answered"
                  aria-valuemin={0}
                  aria-valuemax={Math.max(1, totalCount)}
                  aria-valuenow={answeredCount}
                >
                  <span
                    style={{
                      width: `${totalCount > 0 ? Math.min(100, (answeredCount / totalCount) * 100) : 0}%`,
                    }}
                  />
                </div>
                {displayNotice && <p className="host-watch__timeup">{displayNotice}</p>}
              </div>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
