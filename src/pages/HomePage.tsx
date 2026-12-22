import {
  lazy,
  Suspense,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
} from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Check,
  Circle,
  Diamond,
  Flame,
  ListChecks,
  Plus,
  Share2,
  Sparkles,
  Square,
  Triangle,
  Trophy,
  Users,
  Zap,
} from 'lucide-react';
import { createTimeline, splitText, stagger, type JSAnimation, type TextSplitter } from 'animejs';
import { quizzesApi } from '../api/client';
import { ArenaCoreFallback } from '../components/fx/ArenaCoreFallback';
import { CreateRoomModal } from '../components/quiz/CreateRoomModal';
import { JoinCodeForm } from '../components/quiz/JoinCodeForm';
import { QuizCard, QuizCardSkeleton } from '../components/quiz/QuizCard';
import { Alert } from '../components/ui/Alert';
import { Avatar } from '../components/ui/Avatar';
import { EmptyState } from '../components/ui/EmptyState';
import { useAuth } from '../context/AuthContext';
import { useAsyncData } from '../hooks/useAsyncData';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { useScrollChoreography } from '../hooks/useScrollChoreography';
import { describeError } from '../lib/errors';
import { formatNumber } from '../lib/format';
import { cancelAnimation, prefersReducedMotion, scramble } from '../lib/motion';
import type { QuizSummary } from '../types/api';

const HeroArenaCore = lazy(() => import('../components/fx/HeroArenaCore'));

const MOCK_OPTIONS = ['Mars', 'Jupiter', 'Venus', 'Saturn'];
const MOCK_ICONS = [Triangle, Diamond, Circle, Square];

const MARQUEE_ITEMS = [
  'Speed-based scoring',
  'Live leaderboard',
  'Up to 50 questions',
  'Room codes in seconds',
  'Answer-by-answer review',
  'Works on any device',
  'No downloads',
];

const STEPS = [
  {
    icon: ListChecks,
    title: 'Create or pick a quiz',
    text: 'Build your own with 1–50 questions, or host any public quiz from the community.',
  },
  {
    icon: Share2,
    title: 'Open a room & share the link',
    text: 'You get a 6-character room code and a ready-to-send invite link. Players join in seconds.',
  },
  {
    icon: Trophy,
    title: 'Play live, then review',
    text: 'Speed-based scoring, a live leaderboard, and full answer reviews when the game ends.',
  },
];

const HERO_FADE_PARAMS = ['opacity', 'transform', 'transform-origin', 'filter'] as const;

function clearMotionStyles(element: HTMLElement): void {
  for (const prop of HERO_FADE_PARAMS) element.style.removeProperty(prop);
}

function supportsWebGL(): boolean {
  if (typeof document === 'undefined') return false;
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return false;
    // Software rasterizers (SwiftShader / llvmpipe) can hit single-digit FPS on
    // a full-screen shader scene — use the CSS core there instead.
    const debugInfo = gl.getExtension('WEBGL_debug_renderer_info');
    const rendererName = debugInfo
      ? String(gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL) ?? '')
      : '';
    const loseContext = gl.getExtension('WEBGL_lose_context');
    loseContext?.loseContext();
    if (/swiftshader|llvmpipe|software/i.test(rendererName)) return false;
    return true;
  } catch {
    return false;
  }
}

export function HomePage() {
  useDocumentTitle();
  const { user, isAuthenticated } = useAuth();
  const navigate = useNavigate();
  const [hostQuiz, setHostQuiz] = useState<{ id: string; title: string } | null>(null);
  const [enableCore3d] = useState(() => !prefersReducedMotion() && supportsWebGL());

  const rootRef = useRef<HTMLDivElement>(null);
  const heroRef = useRef<HTMLElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const eyebrowTextRef = useRef<HTMLSpanElement>(null);
  const visualRef = useRef<HTMLDivElement>(null);

  useScrollChoreography(rootRef);

  // Hero entrance choreography: split headline, decode eyebrow, then bring
  // the mock game cards, live chips and CTAs in on a single anime.js timeline.
  useLayoutEffect(() => {
    const hero = heroRef.current;
    if (!hero || prefersReducedMotion()) return;

    const title = titleRef.current;
    const eyebrowText = eyebrowTextRef.current;
    const eyebrowCopy = eyebrowText?.textContent ?? '';
    let splitter: TextSplitter | null = null;
    let words: HTMLElement[] = [];
    let scrambleAnim: JSAnimation | null = null;

    if (title) {
      try {
        splitter = splitText(title, { words: { class: 'split-word' }, accessible: true });
        words = (splitter.words as HTMLElement[]).filter(Boolean);
      } catch {
        splitter = null;
      }
    }

    const fadeEls = Array.from(hero.querySelectorAll<HTMLElement>('[data-hero-fade]'));
    const visual = visualRef.current;
    const question = visual?.querySelector<HTMLElement>('.mock-question') ?? null;
    const board = visual?.querySelector<HTMLElement>('.mock-board') ?? null;
    const pill = visual?.querySelector<HTMLElement>('.mock-pill') ?? null;
    const chips = visual
      ? Array.from(visual.querySelectorAll<HTMLElement>('[data-hero-chip]'))
      : [];
    const cards = [question, board, pill].filter((el): el is HTMLElement => Boolean(el));
    const allElements = [...fadeEls, ...cards, ...chips, ...words];

    // Hide synchronously before first paint so the entrance never flashes.
    if (eyebrowText) eyebrowText.style.opacity = '1';
    for (const el of allElements) el.style.opacity = '0';

    const timeline = createTimeline({
      defaults: { ease: 'outExpo' },
      onComplete: () => {
        for (const el of allElements) clearMotionStyles(el);
      },
    });

    if (words.length > 0) {
      for (const word of words) {
        word.style.transformOrigin = '50% 100%';
      }
      timeline.add(
        words,
        {
          opacity: [0, 1],
          translateY: [52, 0],
          rotateX: [-76, 0],
          scale: [0.9, 1],
          duration: 1180,
          delay: stagger(64, { start: 110 }),
          ease: 'outExpo',
        },
        0,
      );
    } else if (title) {
      allElements.push(title);
      title.style.opacity = '0';
      timeline.add(title, { opacity: [0, 1], translateY: [26, 0], duration: 900 }, 80);
    }

    if (fadeEls.length > 0) {
      timeline.add(
        fadeEls,
        {
          opacity: [0, 1],
          translateY: [22, 0],
          duration: 780,
          delay: stagger(88, { start: 300 }),
          ease: 'outExpo',
        },
        0,
      );
    }

    if (question) {
      timeline.add(
        question,
        {
          opacity: [0, 1],
          translateY: [38, 0],
          translateX: [-32, 0],
          rotateY: [-20, 0],
          rotateZ: [-11, -2.4],
          scale: [0.88, 1],
          duration: 1250,
          ease: 'outExpo',
        },
        260,
      );
    }
    if (board) {
      timeline.add(
        board,
        {
          opacity: [0, 1],
          translateY: [42, 0],
          translateX: [34, 0],
          rotateY: [22, 0],
          rotateZ: [10, 2.6],
          scale: [0.86, 1],
          duration: 1250,
          ease: 'outExpo',
        },
        390,
      );
    }
    if (pill) {
      timeline.add(
        pill,
        {
          opacity: [0, 1],
          translateY: [18, 0],
          scale: [0.6, 1],
          duration: 820,
          ease: 'outBack',
        },
        720,
      );
    }
    if (chips.length > 0) {
      timeline.add(
        chips,
        {
          opacity: [0, 1],
          scale: [0.4, 1],
          duration: 720,
          delay: stagger(110),
          ease: 'outBack',
        },
        820,
      );
    }

    if (eyebrowText) {
      scrambleAnim = scramble(eyebrowText, {
        text: eyebrowCopy,
        chars: 'ABCDEFGHJKLMNPQRSTUVWXYZ',
        duration: 980,
        cursor: false,
        revealRate: 42,
        settleRate: 24,
        settleDuration: 320,
        ariaLabel: eyebrowCopy,
      });
    }

    return () => {
      if (timeline && !timeline.completed) timeline.revert();
      cancelAnimation(scrambleAnim);
      if (eyebrowText) {
        eyebrowText.textContent = eyebrowCopy;
        eyebrowText.style.removeProperty('opacity');
        eyebrowText.removeAttribute('aria-label');
      }
      for (const el of allElements) clearMotionStyles(el);
      if (splitter) splitter.revert();
    };
  }, []);

  const featured = useAsyncData((signal) => quizzesApi.list({ limit: 6, page: 1 }, signal), []);
  const quizzes = featured.data?.items ?? [];

  const handleHost = (quiz: QuizSummary) => {
    if (!isAuthenticated) {
      navigate(`/login?next=${encodeURIComponent('/quizzes')}`);
      return;
    }
    setHostQuiz({ id: quiz.id, title: quiz.title });
  };

  return (
    <div className="home" ref={rootRef}>
      <section className="hero" ref={heroRef}>
        <div className="hero__nebula" aria-hidden="true" />
        <div className="container hero__inner">
          <div className="hero__content">
            <span className="hero__eyebrow" data-hero-fade>
              <Sparkles size={15} aria-hidden="true" />
              <span ref={eyebrowTextRef} className="hero__eyebrow-text">
                Live multiplayer trivia
              </span>
            </span>
            <h1 className="hero__title" ref={titleRef}>
              Host a quiz night.
              <br />
              <span className="grad-text">Anyone with a link can play.</span>
            </h1>
            <p className="hero__lead" data-hero-fade>
              Build a quiz in minutes, open a room, and watch friends battle for the top of the
              leaderboard — live, in real time.
            </p>
            <div className="hero__actions" data-hero-fade>
              <Link
                to={isAuthenticated ? '/quizzes/new' : '/register'}
                className="btn btn-primary btn-lg"
                data-magnetic
              >
                <Plus size={19} aria-hidden="true" />
                {isAuthenticated ? 'Create a quiz' : 'Get started — it’s free'}
              </Link>
              <Link to="/quizzes" className="btn btn-secondary btn-lg" data-magnetic>
                Browse quizzes
                <ArrowRight size={18} aria-hidden="true" />
              </Link>
            </div>
            <div data-hero-fade>
              <JoinCodeForm className="hero__join" />
            </div>
            {isAuthenticated && user ? (
              <div className="hero__stats" aria-label="Your stats" data-hero-fade>
                <div className="hero__stat">
                  <span>Games played</span>
                  <strong>{formatNumber(user.stats.gamesPlayed)}</strong>
                </div>
                <div className="hero__stat">
                  <span>Games won</span>
                  <strong>{formatNumber(user.stats.gamesWon)}</strong>
                </div>
                <div className="hero__stat">
                  <span>Total score</span>
                  <strong>{formatNumber(user.stats.totalScore)}</strong>
                </div>
              </div>
            ) : (
              <div className="hero__proof" data-hero-fade>
                <div className="hero__avatars" aria-hidden="true">
                  <Avatar username="bob" seed="bob" size={28} />
                  <Avatar username="carol" seed="carol" size={28} />
                  <Avatar username="dev" seed="dev" size={28} />
                </div>
                <span>Free to play · No downloads · Works on any device</span>
              </div>
            )}
          </div>

          <div className="hero__visual" ref={visualRef} aria-hidden="true">
            <div className="hero__stage">
              <span className="hero__stage-glow" />
              <span className="hero__stage-ring hero__stage-ring--a" />
              <span className="hero__stage-ring hero__stage-ring--b" />
              <div className="hero__core">
                {enableCore3d ? (
                  <Suspense fallback={<ArenaCoreFallback />}>
                    <HeroArenaCore />
                  </Suspense>
                ) : (
                  <ArenaCoreFallback />
                )}
              </div>
              <span className="hero__stage-floor" />
            </div>

            <div className="hero-float hero-float--question">
              <div className="mock-question">
                <div className="mock-question__top">
                  <span className="mock-eyebrow">Question 2 of 5</span>
                  <span className="mock-timer">12</span>
                </div>
                <p className="mock-question__text">Which planet is the largest?</p>
                <div className="mock-options">
                  {MOCK_OPTIONS.map((label, index) => {
                    const Icon = MOCK_ICONS[index];
                    const correct = index === 1;
                    return (
                      <div
                        key={label}
                        className={`mock-option tone-${index}${correct ? ' is-correct' : ''}`}
                      >
                        <Icon size={15} aria-hidden="true" />
                        <span>{label}</span>
                        {correct && <Check size={15} aria-hidden="true" />}
                      </div>
                    );
                  })}
                </div>
                <div className="mock-question__bar">
                  <span />
                </div>
              </div>
            </div>

            <div className="hero-float hero-float--board">
              <div className="mock-board">
                <div className="mock-board__title">
                  <Trophy size={14} aria-hidden="true" /> Leaderboard
                </div>
                <div className="mock-board__row">
                  <span className="mock-rank mock-rank--1">1</span>
                  <span className="mock-board__name">bob</span>
                  <strong>1,840</strong>
                </div>
                <div className="mock-board__row">
                  <span className="mock-rank mock-rank--2">2</span>
                  <span className="mock-board__name">carol</span>
                  <strong>1,200</strong>
                </div>
                <div className="mock-board__row">
                  <span className="mock-rank mock-rank--3">3</span>
                  <span className="mock-board__name">you</span>
                  <strong>968</strong>
                </div>
              </div>
            </div>

            <div className="mock-pill">
              <span className="live-dot" />
              3 players live
            </div>

            <div className="hero-chip hero-chip--score" data-hero-chip>
              <Zap size={13} aria-hidden="true" />
              +250
            </div>
            <div className="hero-chip hero-chip--streak" data-hero-chip>
              <Flame size={13} aria-hidden="true" />
              3 streak
            </div>
            <div className="hero-chip hero-chip--crown" data-hero-chip>
              <Trophy size={13} aria-hidden="true" />
              Top 3
            </div>
          </div>
        </div>

        <div className="hero-marquee" aria-hidden="true">
          <div className="hero-marquee__track">
            {[0, 1].map((copy) => (
              <div className="hero-marquee__group" key={copy}>
                {MARQUEE_ITEMS.map((item) => (
                  <span className="hero-marquee__item" key={`${copy}-${item}`}>
                    {item}
                  </span>
                ))}
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="section container">
        <div className="section__head">
          <div>
            <p className="eyebrow" data-reveal>
              Fresh from the community
            </p>
            <h2 className="section__title" data-split-reveal>
              Public quizzes to play right now
            </h2>
          </div>
          <Link
            to="/quizzes"
            className="btn btn-ghost"
            data-reveal
            data-reveal-delay="140"
            data-magnetic
          >
            Browse all
            <ArrowRight size={16} aria-hidden="true" />
          </Link>
        </div>

        {featured.loading && !featured.data ? (
          <div className="quiz-grid">
            {Array.from({ length: 3 }, (_, index) => (
              <QuizCardSkeleton key={index} />
            ))}
          </div>
        ) : featured.error ? (
          <Alert
            tone="error"
            title="Could not load public quizzes"
            action={
              <button type="button" className="btn btn-secondary btn-sm" onClick={featured.reload}>
                Try again
              </button>
            }
          >
            {describeError(featured.error)}
          </Alert>
        ) : quizzes.length === 0 ? (
          <EmptyState
            icon={<Sparkles size={26} aria-hidden="true" />}
            title="No public quizzes yet"
            message="Be the first to publish one — it takes less than a minute to build."
            action={
              <Link to={isAuthenticated ? '/quizzes/new' : '/register'} className="btn btn-primary" data-magnetic>
                <Plus size={16} aria-hidden="true" />
                Create the first quiz
              </Link>
            }
          />
        ) : (
          <div className="quiz-grid">
            {quizzes.map((quiz) => (
              <div
                key={quiz.id}
                className="quiz-grid__item"
                data-reveal
                data-reveal-group="quizzes"
              >
                <QuizCard quiz={quiz} viewerId={user?.id} onHost={handleHost} />
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="section container">
        <div className="section__head section__head--center">
          <div>
            <p className="eyebrow" data-reveal>
              How it works
            </p>
            <h2 className="section__title" data-split-reveal>
              From idea to podium in three steps
            </h2>
          </div>
        </div>
        <div className="steps-grid">
          <svg
            className="steps-connector"
            viewBox="0 0 1000 80"
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            <defs>
              <linearGradient id="steps-line" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0" stopColor="#7c6cff" stopOpacity="0.25" />
                <stop offset="0.5" stopColor="#c0b6ff" />
                <stop offset="1" stopColor="#ff6bb5" stopOpacity="0.4" />
              </linearGradient>
            </defs>
            <path
              data-draw-path
              stroke="url(#steps-line)"
              d="M 40 42 C 190 2, 310 78, 500 40 S 810 2, 960 42"
              vectorEffect="non-scaling-stroke"
            />
          </svg>
          {STEPS.map(({ icon: Icon, title, text }, index) => (
            <article
              key={title}
              className="step-card"
              data-tilt
              data-reveal
              data-reveal-group="steps"
              style={{ '--step-index': index } as CSSProperties}
            >
              <span className="step-card__beam" aria-hidden="true" />
              <div className="step-card__top">
                <span className="step-card__num">0{index + 1}</span>
                <span className="step-card__icon">
                  <Icon size={22} aria-hidden="true" />
                </span>
              </div>
              <h3>{title}</h3>
              <p>{text}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="section container">
        <div className="cta-band" data-reveal>
          <div className="cta-band__aurora" aria-hidden="true" />
          <div className="cta-band__grid" aria-hidden="true" />
          <div className="cta-band__glow" aria-hidden="true" />
          <span className="cta-band__ring cta-band__ring--one" aria-hidden="true" />
          <span className="cta-band__ring cta-band__ring--two" aria-hidden="true" />
          <span className="cta-band__spark cta-band__spark--a" aria-hidden="true" />
          <span className="cta-band__spark cta-band__spark--b" aria-hidden="true" />
          <span className="cta-band__spark cta-band__spark--c" aria-hidden="true" />
          <div className="cta-band__copy">
            <p className="eyebrow" data-reveal>
              <Zap size={14} aria-hidden="true" /> Ready when you are
            </p>
            <h2 data-split-reveal>Got a topic in mind? Turn it into a quiz.</h2>
            <p data-reveal data-reveal-delay="140">
              Questions, timers and scoring are handled for you. All you need is a room full of
              friends.
            </p>
          </div>
          <div className="cta-band__actions" data-reveal data-reveal-delay="220">
            <Link
              to={isAuthenticated ? '/quizzes/new' : '/register'}
              className="btn btn-accent btn-lg"
              data-magnetic
            >
              <Plus size={18} aria-hidden="true" />
              Create a quiz
            </Link>
            <Link to="/quizzes" className="btn btn-secondary btn-lg" data-magnetic>
              <Users size={18} aria-hidden="true" />
              Join a game
            </Link>
          </div>
        </div>
      </section>

      <CreateRoomModal quiz={hostQuiz} onClose={() => setHostQuiz(null)} />
    </div>
  );
}
