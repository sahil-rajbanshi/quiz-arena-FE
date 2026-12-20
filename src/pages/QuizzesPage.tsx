import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Plus, Search, SlidersHorizontal, X } from 'lucide-react';
import { quizzesApi } from '../api/client';
import { CreateRoomModal } from '../components/quiz/CreateRoomModal';
import { QuizCard, QuizCardSkeleton } from '../components/quiz/QuizCard';
import { Alert } from '../components/ui/Alert';
import { EmptyState } from '../components/ui/EmptyState';
import { Pagination } from '../components/ui/Pagination';
import { useAuth } from '../context/AuthContext';
import { useAsyncData } from '../hooks/useAsyncData';
import { useDebouncedValue, useDocumentTitle } from '../hooks/useDocumentTitle';
import { describeError } from '../lib/errors';
import { pluralize } from '../lib/format';
import type { QuizSummary } from '../types/api';

const PAGE_SIZE = 9;

export function QuizzesPage() {
  useDocumentTitle('Discover quizzes');
  const { user, isAuthenticated } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const page = Math.max(1, Number(searchParams.get('page')) || 1);
  const category = searchParams.get('category') ?? '';
  const qParam = (searchParams.get('q') ?? '').trim();

  const [searchInput, setSearchInput] = useState(qParam);
  const debouncedSearch = useDebouncedValue(searchInput.trim(), 400);
  const [hostQuiz, setHostQuiz] = useState<{ id: string; title: string } | null>(null);

  // Push the debounced search text into the URL (and reset to page 1).
  // Only sync once the debounce has caught up with what is in the input, so
  // clearing the filters (or back/forward) is never undone by a stale debounce.
  useEffect(() => {
    if (searchInput.trim() !== debouncedSearch) return;
    if (debouncedSearch === qParam) return;
    setSearchParams(
      (current) => {
        const next = new URLSearchParams(current);
        if (debouncedSearch) next.set('q', debouncedSearch);
        else next.delete('q');
        next.delete('page');
        return next;
      },
      { replace: true },
    );
  }, [debouncedSearch, qParam, searchInput, setSearchParams]);

  // Keep the input in sync when the URL changes via back/forward.
  useEffect(() => {
    setSearchInput(qParam);
  }, [qParam]);

  const listQuery = useAsyncData(
    (signal) =>
      quizzesApi.list(
        {
          page,
          limit: PAGE_SIZE,
          search: qParam || undefined,
          category: category || undefined,
        },
        signal,
      ),
    [page, qParam, category],
  );

  // Collect category suggestions from a sample of public quizzes.
  const categorySample = useAsyncData(
    (signal) => quizzesApi.list({ page: 1, limit: 50 }, signal),
    [],
  );

  const categories = useMemo(() => {
    const set = new Set<string>();
    for (const quiz of categorySample.data?.items ?? []) {
      if (quiz.category) set.add(quiz.category);
    }
    for (const quiz of listQuery.data?.items ?? []) {
      if (quiz.category) set.add(quiz.category);
    }
    if (category) set.add(category);
    return [...set].sort((a, b) => a.localeCompare(b));
  }, [categorySample.data, listQuery.data, category]);

  const updateParams = (changes: Record<string, string | null>) => {
    setSearchParams((current) => {
      const next = new URLSearchParams(current);
      for (const [key, value] of Object.entries(changes)) {
        if (value) next.set(key, value);
        else next.delete(key);
      }
      return next;
    });
  };

  const selectCategory = (value: string) => {
    updateParams({ category: value || null, page: null });
  };

  const clearFilters = () => {
    setSearchInput('');
    setSearchParams(new URLSearchParams());
  };

  const handleHost = (quiz: QuizSummary) => {
    if (!isAuthenticated) {
      navigate(`/login?next=${encodeURIComponent('/quizzes')}`);
      return;
    }
    setHostQuiz({ id: quiz.id, title: quiz.title });
  };

  const data = listQuery.data;
  const hasFilters = Boolean(qParam || category);
  const loadingFirst = listQuery.loading && !data;

  return (
    <div className="page container">
      <header className="page-head">
        <div>
          <p className="eyebrow">Discover</p>
          <h1 className="page-title">Find your next quiz</h1>
          <p className="page-subtitle">
            Public quizzes from the community — pick one and host a live room in seconds.
          </p>
        </div>
        <Link to={isAuthenticated ? '/quizzes/new' : '/register'} className="btn btn-primary">
          <Plus size={16} aria-hidden="true" />
          {isAuthenticated ? 'Create quiz' : 'Sign up to create'}
        </Link>
      </header>

      <div className="filter-bar card">
        <div className="search-box">
          <Search size={18} className="search-box__icon" aria-hidden="true" />
          <input
            type="search"
            className="search-box__input"
            placeholder="Search quizzes by title or tag…"
            value={searchInput}
            onChange={(event) => setSearchInput(event.target.value)}
            maxLength={100}
            aria-label="Search public quizzes"
          />
          {searchInput && (
            <button
              type="button"
              className="search-box__clear"
              onClick={() => setSearchInput('')}
              aria-label="Clear search"
            >
              <X size={16} aria-hidden="true" />
            </button>
          )}
        </div>

        {categories.length > 0 && (
          <div className="chip-row" role="group" aria-label="Filter by category">
            <span className="chip-row__label">
              <SlidersHorizontal size={14} aria-hidden="true" />
              Category
            </span>
            <button
              type="button"
              className={`chip${!category ? ' chip--active' : ''}`}
              onClick={() => selectCategory('')}
            >
              All
            </button>
            {categories.map((item) => (
              <button
                key={item}
                type="button"
                className={`chip${category === item ? ' chip--active' : ''}`}
                onClick={() => selectCategory(item === category ? '' : item)}
              >
                {item}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="results-bar">
        <span>
          {loadingFirst
            ? 'Loading quizzes…'
            : data
              ? `${pluralize(data.total, 'quiz', 'quizzes')}${hasFilters ? ' match your filters' : ' available'}`
              : ''}
        </span>
        {hasFilters && (
          <button type="button" className="btn btn-ghost btn-sm" onClick={clearFilters}>
            <X size={15} aria-hidden="true" />
            Clear filters
          </button>
        )}
      </div>

      {listQuery.error && !data ? (
        <Alert
          tone="error"
          title="Could not load quizzes"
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
          {Array.from({ length: 6 }, (_, index) => (
            <QuizCardSkeleton key={index} />
          ))}
        </div>
      ) : data && data.items.length === 0 ? (
        <EmptyState
          icon={<Search size={26} aria-hidden="true" />}
          title={hasFilters ? 'No quizzes match your filters' : 'No public quizzes yet'}
          message={
            hasFilters
              ? 'Try a different search term or category.'
              : 'Publish a quiz and it will show up here for everyone to host and play.'
          }
          action={
            hasFilters ? (
              <button type="button" className="btn btn-secondary" onClick={clearFilters}>
                Clear filters
              </button>
            ) : (
              <Link to={isAuthenticated ? '/quizzes/new' : '/register'} className="btn btn-primary">
                <Plus size={16} aria-hidden="true" />
                {isAuthenticated ? 'Create the first quiz' : 'Sign up to create'}
              </Link>
            )
          }
        />
      ) : data ? (
        <>
          <div className={`quiz-grid${listQuery.loading ? ' is-refreshing' : ''}`}>
            {data.items.map((quiz) => (
              <QuizCard
                key={quiz.id}
                quiz={quiz}
                viewerId={user?.id}
                onHost={handleHost}
              />
            ))}
          </div>
          <Pagination
            page={data.page}
            limit={data.limit}
            total={data.total}
            hasMore={data.hasMore}
            busy={listQuery.loading}
            onChange={(nextPage) => {
              updateParams({ page: nextPage > 1 ? String(nextPage) : null });
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          />
        </>
      ) : null}

      <CreateRoomModal quiz={hostQuiz} onClose={() => setHostQuiz(null)} />
    </div>
  );
}
