import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { FilePlus2, ListChecks, Play, Plus, RefreshCw } from 'lucide-react';
import { quizzesApi } from '../api/client';
import { CreateRoomModal } from '../components/quiz/CreateRoomModal';
import { QuizCard, QuizCardSkeleton } from '../components/quiz/QuizCard';
import { Alert } from '../components/ui/Alert';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { EmptyState } from '../components/ui/EmptyState';
import { Pagination } from '../components/ui/Pagination';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useAsyncData } from '../hooks/useAsyncData';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { describeError } from '../lib/errors';
import { pluralize } from '../lib/format';
import type { QuizSummary } from '../types/api';

const PAGE_SIZE = 9;

export function MyQuizzesPage() {
  useDocumentTitle('My quizzes');
  const { user } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const page = Math.max(1, Number(searchParams.get('page')) || 1);
  const listQuery = useAsyncData(
    (signal) => quizzesApi.mine({ page, limit: PAGE_SIZE }, signal),
    [page],
  );
  const data = listQuery.data;

  const [hostQuiz, setHostQuiz] = useState<{ id: string; title: string } | null>(null);
  const [pendingDelete, setPendingDelete] = useState<QuizSummary | null>(null);
  const [deleting, setDeleting] = useState(false);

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

  const handleDelete = async () => {
    if (!pendingDelete || deleting) return;
    const target = pendingDelete;
    setDeleting(true);
    try {
      await quizzesApi.remove(target.id);
      toast.success(`“${target.title}” was deleted.`);
      setPendingDelete(null);
      // If the last item on a later page was removed, step back a page.
      if (data && data.items.length === 1 && page > 1) {
        goToPage(page - 1);
      } else {
        listQuery.reload();
      }
    } catch (error) {
      toast.error(describeError(error));
    } finally {
      setDeleting(false);
      setPendingDelete(null);
    }
  };

  const loadingFirst = listQuery.loading && !data;

  return (
    <div className="page container my-quizzes">
      <header className="page-head">
        <div>
          <p className="eyebrow">Your library</p>
          <h1 className="page-title">My quizzes</h1>
          <p className="page-subtitle">
            Everything you’ve built — public, private, draft or ready for game night.
          </p>
        </div>
        <div className="page-head__actions">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={listQuery.reload}
            disabled={listQuery.loading}
          >
            <RefreshCw size={16} aria-hidden="true" />
            Refresh
          </button>
          <Link to="/quizzes/new" className="btn btn-primary">
            <Plus size={16} aria-hidden="true" />
            Create quiz
          </Link>
        </div>
      </header>

      {listQuery.error && !data ? (
        <Alert
          tone="error"
          title="Could not load your quizzes"
          action={
            <button type="button" className="btn btn-secondary btn-sm" onClick={listQuery.reload}>
              Try again
            </button>
          }
        >
          {describeError(listQuery.error)}
        </Alert>
      ) : loadingFirst ? (
        <div className="quiz-grid">
          {Array.from({ length: 3 }, (_, index) => (
            <QuizCardSkeleton key={index} />
          ))}
        </div>
      ) : data && data.items.length === 0 ? (
        <EmptyState
          icon={<FilePlus2 size={28} aria-hidden="true" />}
          title={page > 1 ? 'Nothing on this page' : 'You haven’t created a quiz yet'}
          message={
            page > 1
              ? 'That page is empty — head back to the first page of your library.'
              : 'Build one in minutes: add a title, a handful of questions, and you’re ready to host a live room.'
          }
          action={
            page > 1 ? (
              <button type="button" className="btn btn-secondary" onClick={() => goToPage(1)}>
                Back to page 1
              </button>
            ) : (
              <Link to="/quizzes/new" className="btn btn-primary">
                <Plus size={16} aria-hidden="true" />
                Create your first quiz
              </Link>
            )
          }
        />
      ) : data ? (
        <>
          <div className="results-bar">
            <span>
              <ListChecks size={15} aria-hidden="true" /> {pluralize(data.total, 'quiz', 'quizzes')}{' '}
              in your library
            </span>
          </div>
          <div className={`quiz-grid${listQuery.loading ? ' is-refreshing' : ''}`}>
            {data.items.map((quiz) => (
              <QuizCard
                key={quiz.id}
                quiz={quiz}
                viewerId={user?.id}
                showVisibility
                onHost={(item) => setHostQuiz({ id: item.id, title: item.title })}
                onEdit={(item) => navigate(`/quizzes/${item.id}/edit`)}
                onDelete={(item) => setPendingDelete(item)}
              />
            ))}
          </div>
          <Pagination
            page={data.page}
            limit={data.limit}
            total={data.total}
            hasMore={data.hasMore}
            busy={listQuery.loading}
            onChange={goToPage}
          />
        </>
      ) : null}

      <section className="tip-card card">
        <span className="tip-card__icon" aria-hidden="true">
          <Play size={20} />
        </span>
        <div>
          <h2>Hosting a quiz someone else built?</h2>
          <p>
            You can host any public quiz from Discover — or share your own invite link and let
            players join with a single click.{' '}
            <Link to="/quizzes" className="text-link">
              Browse public quizzes →
            </Link>
          </p>
        </div>
      </section>

      <CreateRoomModal quiz={hostQuiz} onClose={() => setHostQuiz(null)} />

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title={pendingDelete ? `Delete “${pendingDelete.title}”?` : 'Delete quiz?'}
        confirmLabel="Delete quiz"
        tone="danger"
        busy={deleting}
        onConfirm={() => void handleDelete()}
        onCancel={() => setPendingDelete(null)}
      >
        This permanently removes the quiz and all of its questions. Quizzes used by a lobby or a
        live game can’t be deleted until that room finishes or is cancelled.
      </ConfirmDialog>
    </div>
  );
}
