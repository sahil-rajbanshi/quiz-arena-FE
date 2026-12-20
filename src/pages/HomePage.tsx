import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Check,
  Circle,
  Diamond,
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
import { quizzesApi } from '../api/client';
import { CreateRoomModal } from '../components/quiz/CreateRoomModal';
import { JoinCodeForm } from '../components/quiz/JoinCodeForm';
import { QuizCard, QuizCardSkeleton } from '../components/quiz/QuizCard';
import { Alert } from '../components/ui/Alert';
import { Avatar } from '../components/ui/Avatar';
import { EmptyState } from '../components/ui/EmptyState';
import { useAuth } from '../context/AuthContext';
import { useAsyncData } from '../hooks/useAsyncData';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { describeError } from '../lib/errors';
import { formatNumber } from '../lib/format';
import type { QuizSummary } from '../types/api';

const MOCK_OPTIONS = ['Mars', 'Jupiter', 'Venus', 'Saturn'];
const MOCK_ICONS = [Triangle, Diamond, Circle, Square];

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

export function HomePage() {
  useDocumentTitle();
  const { user, isAuthenticated } = useAuth();
  const navigate = useNavigate();
  const [hostQuiz, setHostQuiz] = useState<{ id: string; title: string } | null>(null);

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
    <div className="home">
      <section className="hero">
        <div className="container hero__inner">
          <div className="hero__content">
            <span className="hero__eyebrow">
              <Sparkles size={15} aria-hidden="true" />
              Live multiplayer trivia
            </span>
            <h1 className="hero__title">
              Host a quiz night.
              <br />
              <span className="grad-text">Anyone with a link can play.</span>
            </h1>
            <p className="hero__lead">
              Build a quiz in minutes, open a room, and watch friends battle for the top of the
              leaderboard — live, in real time.
            </p>
            <div className="hero__actions">
              <Link
                to={isAuthenticated ? '/quizzes/new' : '/register'}
                className="btn btn-primary btn-lg"
              >
                <Plus size={19} aria-hidden="true" />
                {isAuthenticated ? 'Create a quiz' : 'Get started — it’s free'}
              </Link>
              <Link to="/quizzes" className="btn btn-secondary btn-lg">
                Browse quizzes
                <ArrowRight size={18} aria-hidden="true" />
              </Link>
            </div>
            <JoinCodeForm className="hero__join" />
            {isAuthenticated && user ? (
              <div className="hero__stats" aria-label="Your stats">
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
              <div className="hero__proof">
                <div className="hero__avatars" aria-hidden="true">
                  <Avatar username="bob" seed="bob" size={28} />
                  <Avatar username="carol" seed="carol" size={28} />
                  <Avatar username="dev" seed="dev" size={28} />
                </div>
                <span>Free to play · No downloads · Works on any device</span>
              </div>
            )}
          </div>

          <div className="hero__visual" aria-hidden="true">
            <div className="hero-orb hero-orb--one" />
            <div className="hero-orb hero-orb--two" />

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

            <div className="mock-pill">
              <span className="live-dot" />
              3 players live
            </div>
          </div>
        </div>
      </section>

      <section className="section container">
        <div className="section__head">
          <div>
            <p className="eyebrow">Fresh from the community</p>
            <h2 className="section__title">Public quizzes to play right now</h2>
          </div>
          <Link to="/quizzes" className="btn btn-ghost">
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
              <Link to={isAuthenticated ? '/quizzes/new' : '/register'} className="btn btn-primary">
                <Plus size={16} aria-hidden="true" />
                Create the first quiz
              </Link>
            }
          />
        ) : (
          <div className="quiz-grid">
            {quizzes.map((quiz) => (
              <QuizCard
                key={quiz.id}
                quiz={quiz}
                viewerId={user?.id}
                onHost={handleHost}
              />
            ))}
          </div>
        )}
      </section>

      <section className="section container">
        <div className="section__head section__head--center">
          <div>
            <p className="eyebrow">How it works</p>
            <h2 className="section__title">From idea to podium in three steps</h2>
          </div>
        </div>
        <div className="steps-grid">
          {STEPS.map(({ icon: Icon, title, text }, index) => (
            <article key={title} className="step-card">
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
        <div className="cta-band">
          <div className="cta-band__glow" aria-hidden="true" />
          <div className="cta-band__copy">
            <p className="eyebrow">
              <Zap size={14} aria-hidden="true" /> Ready when you are
            </p>
            <h2>Got a topic in mind? Turn it into a quiz.</h2>
            <p>
              Questions, timers and scoring are handled for you. All you need is a room full of
              friends.
            </p>
          </div>
          <div className="cta-band__actions">
            <Link
              to={isAuthenticated ? '/quizzes/new' : '/register'}
              className="btn btn-accent btn-lg"
            >
              <Plus size={18} aria-hidden="true" />
              Create a quiz
            </Link>
            <Link to="/quizzes" className="btn btn-secondary btn-lg">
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
