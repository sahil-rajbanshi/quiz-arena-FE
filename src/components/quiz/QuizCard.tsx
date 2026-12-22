import { Link } from 'react-router-dom';
import { Clock, ListChecks, Pencil, Play, Trash2, Users } from 'lucide-react';
import type { QuizSummary } from '../../types/api';
import { formatNumber, formatRelative } from '../../lib/format';
import { Avatar } from '../ui/Avatar';
import { Badge } from '../ui/Badge';

interface QuizCardProps {
  quiz: QuizSummary;
  viewerId?: string | null;
  /** Show the public/private pill (used in "My quizzes"). */
  showVisibility?: boolean;
  onHost?: (quiz: QuizSummary) => void;
  onEdit?: (quiz: QuizSummary) => void;
  onDelete?: (quiz: QuizSummary) => void;
  hostDisabled?: boolean;
}

export function QuizCard({
  quiz,
  viewerId,
  showVisibility = false,
  onHost,
  onEdit,
  onDelete,
  hostDisabled,
}: QuizCardProps) {
  const isOwner = Boolean(viewerId && quiz.owner === viewerId);
  const canHost = quiz.visibility === 'public' || isOwner;
  const visibleTags = quiz.tags.slice(0, 3);
  const extraTags = quiz.tags.length - visibleTags.length;

  return (
    <article className="quiz-card" data-tilt>
      <div className="quiz-card__top">
        <div className="quiz-card__badges">
          {quiz.category && <Badge tone="primary">{quiz.category}</Badge>}
          {isOwner && <Badge tone="accent">Yours</Badge>}
          {showVisibility && (
            <Badge tone={quiz.visibility === 'public' ? 'success' : 'neutral'}>
              {quiz.visibility === 'public' ? 'Public' : 'Private'}
            </Badge>
          )}
        </div>
        {(onEdit || onDelete) && (
          <div className="quiz-card__tools">
            {onEdit && (
              <button
                type="button"
                className="icon-btn icon-btn--sm"
                onClick={() => onEdit(quiz)}
                aria-label={`Edit ${quiz.title}`}
                title="Edit quiz"
              >
                <Pencil size={15} aria-hidden="true" />
              </button>
            )}
            {onDelete && (
              <button
                type="button"
                className="icon-btn icon-btn--sm icon-btn--danger"
                onClick={() => onDelete(quiz)}
                aria-label={`Delete ${quiz.title}`}
                title="Delete quiz"
              >
                <Trash2 size={15} aria-hidden="true" />
              </button>
            )}
          </div>
        )}
      </div>

      <h3 className="quiz-card__title">
        <Link to={`/quizzes/${quiz.id}`}>{quiz.title}</Link>
      </h3>

      <p className="quiz-card__description">
        {quiz.description?.trim() || 'No description provided for this quiz.'}
      </p>

      {quiz.tags.length > 0 && (
        <div className="quiz-card__tags">
          {visibleTags.map((tag) => (
            <span key={tag} className="tag">
              #{tag}
            </span>
          ))}
          {extraTags > 0 && <span className="tag tag--more">+{extraTags}</span>}
        </div>
      )}

      <div className="quiz-card__meta">
        <span title={`${quiz.questionCount} questions`}>
          <ListChecks size={15} aria-hidden="true" />
          {quiz.questionCount} {quiz.questionCount === 1 ? 'question' : 'questions'}
        </span>
        <span title={`Played ${formatNumber(quiz.timesPlayed)} times`}>
          <Users size={15} aria-hidden="true" />
          {formatNumber(quiz.timesPlayed)} {quiz.timesPlayed === 1 ? 'play' : 'plays'}
        </span>
        <span title={`Created ${formatRelative(quiz.createdAt)}`}>
          <Clock size={15} aria-hidden="true" />
          {formatRelative(quiz.createdAt)}
        </span>
      </div>

      <div className="quiz-card__footer">
        <div className="quiz-card__owner">
          <Avatar username={quiz.ownerUsername} seed={quiz.owner} size={26} />
          <span>{quiz.ownerUsername ?? 'Unknown host'}</span>
        </div>
        <div className="quiz-card__actions">
          <Link
            to={`/quizzes/${quiz.id}`}
            className="btn btn-ghost btn-sm"
            aria-label={`View details for ${quiz.title}`}
          >
            Details
          </Link>
          {onHost && canHost && (
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => onHost(quiz)}
              disabled={hostDisabled}
            >
              <Play size={15} aria-hidden="true" />
              Host room
            </button>
          )}
        </div>
      </div>
    </article>
  );
}

export function QuizCardSkeleton() {
  return (
    <div className="quiz-card quiz-card--skeleton" aria-hidden="true">
      <div className="skeleton skeleton--pill" />
      <div className="skeleton skeleton--title" />
      <div className="skeleton skeleton--line" />
      <div className="skeleton skeleton--line skeleton--short" />
      <div className="quiz-card__footer">
        <div className="skeleton skeleton--avatar" />
        <div className="skeleton skeleton--button" />
      </div>
    </div>
  );
}
