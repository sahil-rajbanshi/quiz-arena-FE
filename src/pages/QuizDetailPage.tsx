import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  Check,
  Clock,
  Eye,
  EyeOff,
  ListChecks,
  Pencil,
  Play,
  RefreshCw,
  SearchX,
  Trash2,
  Trophy,
  UserRound,
  Users,
} from 'lucide-react';
import { quizzesApi } from '../api/client';
import { CreateRoomModal } from '../components/quiz/CreateRoomModal';
import { Alert } from '../components/ui/Alert';
import { Avatar } from '../components/ui/Avatar';
import { Badge } from '../components/ui/Badge';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { PageLoader } from '../components/ui/Spinner';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useAsyncData } from '../hooks/useAsyncData';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { describeError, isApiError } from '../lib/errors';
import {
  formatDateTime,
  formatNumber,
  formatRelative,
  optionLetter,
  pluralize,
} from '../lib/format';
import type { Quiz } from '../types/api';

function QuestionPreview({
  quiz,
  index,
  canSeeAnswer,
}: {
  quiz: Quiz;
  index: number;
  canSeeAnswer: boolean;
}) {
  const question = quiz.questions[index];
  const correctIndex = canSeeAnswer ? question.correctIndex : undefined;

  return (
    <li className="detail-question card">
      <header className="detail-question__head">
        <span className="detail-question__num" aria-hidden="true">
          {index + 1}
        </span>
        <h3 className="detail-question__text">{question.text}</h3>
        <div className="detail-question__meta">
          <Badge tone="neutral" icon={<Clock size={13} aria-hidden="true" />}>
            {question.timeLimitSec}s
          </Badge>
          <Badge tone="accent">{formatNumber(question.points)} pts</Badge>
        </div>
      </header>

      <ul className="detail-options">
        {question.options.map((option, optionIndex) => {
          const isCorrect = correctIndex === optionIndex;
          return (
            <li
              key={optionIndex}
              className={`detail-option${isCorrect ? ' is-correct' : ''}`}
            >
              <span
                className={`option-btn__letter option-letter--${optionIndex}`}
                aria-hidden="true"
              >
                {optionLetter(optionIndex)}
              </span>
              <span className="detail-option__text">{option}</span>
              {isCorrect && (
                <span className="detail-option__correct">
                  <Check size={14} aria-hidden="true" />
                  Correct answer
                </span>
              )}
            </li>
          );
        })}
      </ul>
    </li>
  );
}

export function QuizDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { user, isAuthenticated } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  const quizQuery = useAsyncData((signal) => quizzesApi.get(id ?? '', signal), [id], {
    enabled: Boolean(id),
  });
  const quiz = quizQuery.data?.quiz ?? null;
  const isOwner = Boolean(user && quiz && quiz.owner === user.id);
  const canHost = Boolean(quiz && (quiz.visibility === 'public' || isOwner));

  useDocumentTitle(quiz ? quiz.title : 'Quiz');

  const [hostQuiz, setHostQuiz] = useState<{ id: string; title: string } | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const handleHost = () => {
    if (!quiz) return;
    if (!isAuthenticated) {
      navigate(`/login?next=${encodeURIComponent(`/quizzes/${quiz.id}`)}`);
      return;
    }
    setHostQuiz({ id: quiz.id, title: quiz.title });
  };

  const handleDelete = async () => {
    if (!quiz || deleting) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      await quizzesApi.remove(quiz.id);
      setConfirmDelete(false);
      toast.success(`“${quiz.title}” was deleted.`);
      navigate('/quizzes/mine', { replace: true });
    } catch (error) {
      const message = describeError(error);
      setDeleteError(message);
      toast.error(message);
      setDeleting(false);
      setConfirmDelete(false);
    }
  };

  if (quizQuery.loading && !quiz) {
    return (
      <div className="page container">
        <PageLoader label="Loading quiz…" />
      </div>
    );
  }

  if (!quiz) {
    const error = quizQuery.error;
    const notFound =
      !error || (isApiError(error) && (error.code === 'QUIZ_NOT_FOUND' || error.status === 404));

    return (
      <div className="page container">
        <div className="room-gate">
          <div className={`room-gate__card card room-gate__card--${notFound ? 'warning' : 'danger'}`}>
            <div className="room-gate__icon" aria-hidden="true">
              {notFound ? <SearchX size={28} /> : <AlertCircle size={28} />}
            </div>
            <h1 className="room-gate__title">{notFound ? 'Quiz not found' : 'Could not load this quiz'}</h1>
            <p className="room-gate__subtitle">
              {notFound
                ? 'This quiz may have been deleted, or it’s private and belongs to someone else.'
                : describeError(error)}
            </p>
            <div className="room-gate__actions">
              <Link to="/quizzes" className="btn btn-primary btn-lg">
                <ArrowLeft size={17} aria-hidden="true" />
                Browse quizzes
              </Link>
              {!notFound && (
                <button type="button" className="btn btn-secondary btn-lg" onClick={quizQuery.reload}>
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

  const questions = quiz.questions;
  const totalSeconds = questions.reduce((sum, question) => sum + question.timeLimitSec, 0);
  const maxPoints = questions.reduce(
    (sum, question) => sum + Math.max(1, Math.round(question.points / 2)),
    0,
  );

  return (
    <div className="page container quiz-detail">
      <Link to="/quizzes" className="breadcrumb">
        <ArrowLeft size={15} aria-hidden="true" />
        All quizzes
      </Link>

      <header className="quiz-detail__hero card">
        <div className="quiz-detail__glow" aria-hidden="true" />
        <div className="quiz-detail__main">
          <div className="quiz-detail__badges">
            {quiz.category ? (
              <Badge tone="primary">{quiz.category}</Badge>
            ) : (
              <Badge tone="neutral">Trivia</Badge>
            )}
            <Badge tone={quiz.visibility === 'public' ? 'success' : 'neutral'}>
              {quiz.visibility === 'public' ? (
                <>
                  <Eye size={13} aria-hidden="true" /> Public
                </>
              ) : (
                <>
                  <EyeOff size={13} aria-hidden="true" /> Private
                </>
              )}
            </Badge>
            {isOwner && <Badge tone="accent">Your quiz</Badge>}
          </div>

          <h1 className="quiz-detail__title">{quiz.title}</h1>
          <p className="quiz-detail__description">
            {quiz.description?.trim() || 'The host hasn’t added a description for this quiz.'}
          </p>

          {quiz.tags.length > 0 && (
            <div className="quiz-detail__tags">
              {quiz.tags.map((tag) => (
                <Link
                  key={tag}
                  to={`/quizzes?q=${encodeURIComponent(tag)}`}
                  className="tag tag--link"
                >
                  #{tag}
                </Link>
              ))}
            </div>
          )}

          <div className="quiz-detail__byline">
            <Avatar username={quiz.ownerUsername} seed={quiz.owner} size={32} />
            <span>
              Hosted by{' '}
              <Link to={`/users/${quiz.owner}`} className="text-link">
                {quiz.ownerUsername ?? 'Unknown host'}
              </Link>
            </span>
            <span className="quiz-detail__dot" aria-hidden="true">
              •
            </span>
            <span title={formatDateTime(quiz.createdAt)}>
              Created {formatRelative(quiz.createdAt)}
            </span>
          </div>
        </div>

        <div className="quiz-detail__cta">
          {canHost ? (
            <button
              type="button"
              className="btn btn-primary btn-lg btn-block"
              onClick={handleHost}
            >
              <Play size={19} aria-hidden="true" />
              {isAuthenticated ? 'Host a live room' : 'Log in to host'}
            </button>
          ) : (
            <div className="quiz-detail__private-note">
              <EyeOff size={18} aria-hidden="true" />
              <p>
                <strong>Private quiz</strong>
                Only its owner can see and host it. Ask them for an invite link to play.
              </p>
            </div>
          )}

          {isOwner && (
            <div className="quiz-detail__owner-actions">
              <Link to={`/quizzes/${quiz.id}/edit`} className="btn btn-secondary btn-block">
                <Pencil size={16} aria-hidden="true" />
                Edit quiz
              </Link>
              <button
                type="button"
                className="btn btn-ghost btn-block quiz-detail__delete"
                onClick={() => {
                  setDeleteError(null);
                  setConfirmDelete(true);
                }}
              >
                <Trash2 size={16} aria-hidden="true" />
                Delete quiz
              </button>
            </div>
          )}

          {canHost && (
            <p className="hint quiz-detail__cta-hint">
              You’ll get a 6-character room code and an invite link to share.
            </p>
          )}
        </div>
      </header>

      {deleteError && (
        <Alert tone="error" title="Could not delete this quiz" onDismiss={() => setDeleteError(null)}>
          {deleteError}
        </Alert>
      )}

      <dl className="quiz-stats">
        <div className="quiz-stat card">
          <span className="quiz-stat__icon quiz-stat__icon--primary" aria-hidden="true">
            <ListChecks size={19} />
          </span>
          <dt>Questions</dt>
          <dd>{questions.length}</dd>
        </div>
        <div className="quiz-stat card">
          <span className="quiz-stat__icon quiz-stat__icon--accent" aria-hidden="true">
            <Trophy size={19} />
          </span>
          <dt>Base points</dt>
          <dd>{formatNumber(maxPoints)}</dd>
        </div>
        <div className="quiz-stat card">
          <span className="quiz-stat__icon quiz-stat__icon--info" aria-hidden="true">
            <Clock size={19} />
          </span>
          <dt>Play time</dt>
          <dd>≈ {Math.max(1, Math.round(totalSeconds / 60))} min</dd>
        </div>
        <div className="quiz-stat card">
          <span className="quiz-stat__icon quiz-stat__icon--success" aria-hidden="true">
            <Users size={19} />
          </span>
          <dt>Times played</dt>
          <dd>{formatNumber(quiz.timesPlayed)}</dd>
        </div>
      </dl>

      <section className="quiz-detail__questions" aria-labelledby="quiz-questions-title">
        <div className="section__head">
          <div>
            <p className="eyebrow">Question preview</p>
            <h2 className="section__title" id="quiz-questions-title">
              {pluralize(questions.length, 'question')} inside
            </h2>
          </div>
          {isOwner ? (
            <Badge tone="accent" icon={<UserRound size={13} aria-hidden="true" />}>
              Answers visible to you only
            </Badge>
          ) : (
            <Badge tone="neutral" icon={<EyeOff size={13} aria-hidden="true" />}>
              Answers revealed during the game
            </Badge>
          )}
        </div>

        {!isOwner && (
          <Alert tone="info" title="No spoilers here">
            Everyone sees the question and options when the host starts the game — the correct
            answers are revealed live after each round.
          </Alert>
        )}

        <ol className="detail-questions">
          {questions.map((_, index) => (
            <QuestionPreview key={index} quiz={quiz} index={index} canSeeAnswer={isOwner} />
          ))}
        </ol>
      </section>

      <div className="quiz-detail__bottom-cta card">
        <div>
          <h2>Ready to run this quiz?</h2>
          <p>
            {canHost
              ? 'Open a room, share one link, and every player’s screen stays in sync.'
              : 'This quiz is private. Only its owner can host a room for it.'}
          </p>
        </div>
        {canHost && (
          <button type="button" className="btn btn-primary btn-lg" onClick={handleHost}>
            <Play size={18} aria-hidden="true" />
            Host a live room
          </button>
        )}
      </div>

      <CreateRoomModal quiz={hostQuiz} onClose={() => setHostQuiz(null)} />

      <ConfirmDialog
        open={confirmDelete}
        title={`Delete “${quiz.title}”?`}
        confirmLabel="Delete quiz"
        tone="danger"
        busy={deleting}
        onConfirm={() => void handleDelete()}
        onCancel={() => setConfirmDelete(false)}
      >
        This permanently removes the quiz and its {pluralize(questions.length, 'question')}. Rooms
        already in progress keep their question snapshot, but finished games won’t be able to
        reference it. You can’t undo this.
      </ConfirmDialog>
    </div>
  );
}
