import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Globe2,
  Search,
  UserRound,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import Modal from './Modal';
import { TopicArt } from './Artwork';
import { api } from '../lib/api';
import { artKind, titleCase } from '../lib/samples';

const PAGE_SIZE = 12;
const ID_PATTERN = /^[a-f0-9]{24}$/i;

export default function QuizPicker({ close, onChoose, busy, currentQuizId, actionError }) {
  const [scope, setScope] = useState('public');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(0);
  const [selected, setSelected] = useState(null);
  const [detail, setDetail] = useState(null);
  const [questionIndex, setQuestionIndex] = useState(0);
  const [loading, setLoading] = useState(true);
  const [detailLoading, setDetailLoading] = useState(false);
  const [error, setError] = useState('');
  const [detailError, setDetailError] = useState('');
  const [mobilePreview, setMobilePreview] = useState(false);
  const pendingEdge = useRef(null);
  const listRef = useRef(null);
  const questionRef = useRef(null);
  const query = search.trim();
  const idSearch = ID_PATTERN.test(query);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const selectedIndex = items.findIndex((quiz) => quiz.id === selected?.id);
  const position = selectedIndex < 0 ? 0 : (page - 1) * PAGE_SIZE + selectedIndex + 1;

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError('');
    const timer = setTimeout(
      async () => {
        try {
          let result;
          if (idSearch) {
            const data = await api('/quizzes/' + query, { signal: controller.signal });
            result = { items: [data.quiz], total: 1 };
          } else {
            const params = new URLSearchParams({ page: String(page), limit: String(PAGE_SIZE) });
            if (query) params.set('search', query);
            result = await api('/quizzes' + (scope === 'mine' ? '/mine' : '') + '?' + params, {
              signal: controller.signal,
            });
          }
          if (controller.signal.aborted) return;
          const nextItems = result.items || [];
          setItems(nextItems);
          setTotal(result.total || 0);
          const edge = pendingEdge.current;
          pendingEdge.current = null;
          setSelected((previous) => {
            if (edge === 'last') return nextItems.at(-1) || null;
            if (edge === 'first') return nextItems[0] || null;
            return nextItems.find((q) => q.id === previous?.id) || nextItems[0] || null;
          });
        } catch (e) {
          if (e.name !== 'AbortError') {
            setError(e.message);
            setItems([]);
            setTotal(0);
            setSelected(null);
          }
        } finally {
          if (!controller.signal.aborted) setLoading(false);
        }
      },
      query ? 250 : 0,
    );
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [scope, query, page, idSearch]);

  useEffect(() => {
    const controller = new AbortController();
    setDetail(null);
    setDetailError('');
    setQuestionIndex(0);
    if (!selected?.id) {
      setDetailLoading(false);
      return () => controller.abort();
    }
    setDetailLoading(true);
    api('/quizzes/' + selected.id, { signal: controller.signal })
      .then((data) => setDetail(data.quiz))
      .catch((e) => {
        if (e.name !== 'AbortError') setDetailError(e.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setDetailLoading(false);
      });
    return () => controller.abort();
  }, [selected?.id]);

  useEffect(() => {
    const list = listRef.current;
    const row = list?.querySelector('[aria-pressed="true"]');
    if (!row) return;
    const top = row.getBoundingClientRect().top - list.getBoundingClientRect().top;
    const bottom = top + row.offsetHeight;
    if (top < 0) list.scrollTop += top;
    else if (bottom > list.clientHeight) list.scrollTop += bottom - list.clientHeight;
  }, [selected?.id, loading]);

  useEffect(() => {
    const element = questionRef.current;
    if (!element || !detail || window.matchMedia('(prefers-reduced-motion: reduce)').matches)
      return;
    let cancelled = false;
    let animation;
    import('animejs/animation')
      .then(({ animate }) => {
        if (cancelled) return;
        animation = animate(element, {
          opacity: { from: 0.72, to: 1 },
          y: { from: 4, to: 0 },
          duration: 220,
          ease: 'outCubic',
        });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
      animation?.revert();
    };
  }, [detail?.id, questionIndex]);

  function resetBrowse() {
    pendingEdge.current = null;
    setPage(1);
    setSelected(null);
    setMobilePreview(false);
  }

  function moveQuiz(direction) {
    if (loading || selectedIndex < 0) return;
    const next = selectedIndex + direction;
    if (next >= 0 && next < items.length) {
      setSelected(items[next]);
    } else if (!idSearch && page + direction >= 1 && page + direction <= pages) {
      pendingEdge.current = direction > 0 ? 'first' : 'last';
      setPage(page + direction);
    }
  }

  function changePage(nextPage) {
    pendingEdge.current = 'first';
    setPage(nextPage);
  }

  const question = detail?.questions?.[questionIndex];
  const questionCount = detail?.questions?.length || 0;
  const kind = artKind(selected?.category);
  return (
    <Modal
      title="Choose the next quiz"
      description="Browse and preview a quiz before loading it into this room."
      onClose={close}
      className="quiz-picker-modal"
    >
      <div className={'quiz-browser' + (mobilePreview ? ' show-preview' : '')}>
        <section className="quiz-browser-list" aria-label="Browse quizzes">
          {idSearch ? (
            <p className="quiz-browser-lookup-label">Quiz ID lookup</p>
          ) : (
            <div className="quiz-browser-tabs" aria-label="Quiz collection">
              <button
                type="button"
                aria-pressed={scope === 'public'}
                onClick={() => {
                  if (scope !== 'public') {
                    setScope('public');
                    resetBrowse();
                  }
                }}
              >
                <Globe2 size={16} /> Public quizzes
              </button>
              <button
                type="button"
                aria-pressed={scope === 'mine'}
                onClick={() => {
                  if (scope !== 'mine') {
                    setScope('mine');
                    resetBrowse();
                  }
                }}
              >
                <UserRound size={16} /> My quizzes
              </button>
            </div>
          )}
          <label className="quiz-browser-search">
            <Search size={17} />
            <input
              value={search}
              onChange={(e) => {
                const value = e.target.value;
                setSearch(value);
                if (value.trim() !== query) resetBrowse();
              }}
              placeholder="Search title or paste quiz ID"
              aria-label="Search title or paste quiz ID"
              maxLength={100}
            />
          </label>
          <div className="quiz-browser-list-content" ref={listRef} aria-busy={loading}>
            {loading ? (
              <p className="quiz-browser-message" role="status">
                Loading quizzes…
              </p>
            ) : error ? (
              <p className="quiz-browser-message" role="alert">
                {error}
              </p>
            ) : !items.length ? (
              <p className="quiz-browser-message">
                No quizzes found. Try another search or collection.
              </p>
            ) : (
              items.map((quiz) => (
                <button
                  type="button"
                  key={quiz.id}
                  className="quiz-browser-row"
                  aria-pressed={selected?.id === quiz.id}
                  onClick={() => {
                    setSelected(quiz);
                    setMobilePreview(true);
                  }}
                >
                  <span
                    className={
                      'quiz-browser-swatch topic-' + artKind(quiz.category).replace(' ', '-')
                    }
                  />
                  <span className="quiz-browser-row-copy">
                    <strong>{quiz.title}</strong>
                    <small>
                      {titleCase(quiz.category)} · {quiz.questionCount}{' '}
                      {quiz.questionCount === 1 ? 'question' : 'questions'}
                    </small>
                  </span>
                  <ChevronRight size={16} />
                </button>
              ))
            )}
          </div>
          {!idSearch && pages > 1 && (
            <div className="quiz-browser-pagination">
              <button
                type="button"
                aria-label="Previous page"
                disabled={loading || page <= 1}
                onClick={() => changePage(page - 1)}
              >
                <ChevronLeft size={18} />
              </button>
              <span>
                Page {page} of {pages}
              </span>
              <button
                type="button"
                aria-label="Next page"
                disabled={loading || page >= pages}
                onClick={() => changePage(page + 1)}
              >
                <ChevronRight size={18} />
              </button>
            </div>
          )}
        </section>
        <section className="quiz-browser-preview" aria-label="Quiz preview">
          <button
            className="quiz-browser-back"
            type="button"
            onClick={() => setMobilePreview(false)}
          >
            <ArrowLeft size={16} /> Back to quizzes
          </button>
          <div className="quiz-browser-quiz-nav">
            <button type="button" disabled={loading || position <= 1} onClick={() => moveQuiz(-1)}>
              <ChevronLeft size={17} /> Previous quiz
            </button>
            <span>{position ? position + ' of ' + total : '0 quizzes'}</span>
            <button
              type="button"
              disabled={loading || position >= total || !position}
              onClick={() => moveQuiz(1)}
            >
              Next quiz <ChevronRight size={17} />
            </button>
          </div>
          {selected && !loading ? (
            <>
              <div className="quiz-browser-preview-body" key={selected.id}>
                <div className="quiz-browser-art">
                  <div className={'quiz-browser-artwork topic-' + kind.replace(' ', '-')}>
                    <TopicArt kind={kind} />
                  </div>
                  {selected.id === currentQuizId && (
                    <span className="quiz-browser-current">Previous quiz</span>
                  )}
                </div>
                <div className="quiz-browser-description">
                  <span className="quiz-browser-category">{titleCase(selected.category)}</span>
                  <h3>{selected.title}</h3>
                  <p>{selected.description || 'No description provided.'}</p>
                  <span className="quiz-browser-count">
                    <BookOpen size={16} /> {selected.questionCount}{' '}
                    {selected.questionCount === 1 ? 'question' : 'questions'}
                  </span>
                </div>
                <div className="quiz-browser-question" ref={questionRef}>
                  {detailLoading ? (
                    <p role="status">Loading preview…</p>
                  ) : detailError ? (
                    <p role="alert">{detailError}</p>
                  ) : question ? (
                    <>
                      <div className="quiz-browser-question-heading">
                        <strong>Question preview</strong>
                        <span>
                          {questionIndex + 1} / {questionCount}
                        </span>
                      </div>
                      <p>{question.text}</p>
                      <div className="quiz-browser-options">
                        {question.options.map((option, index) => (
                          <span key={index}>
                            {String.fromCharCode(65 + index)}. {option}
                          </span>
                        ))}
                      </div>
                      <div className="quiz-browser-question-nav">
                        <button
                          type="button"
                          disabled={questionIndex === 0}
                          onClick={() => setQuestionIndex((i) => i - 1)}
                        >
                          <ChevronLeft size={15} /> Previous
                        </button>
                        <button
                          type="button"
                          disabled={questionIndex >= questionCount - 1}
                          onClick={() => setQuestionIndex((i) => i + 1)}
                        >
                          Next <ChevronRight size={15} />
                        </button>
                      </div>
                    </>
                  ) : null}
                </div>
              </div>
              <div className="quiz-browser-preview-actions">
                <Link
                  className="text-link"
                  to={'/quiz/' + selected.id}
                  target="_blank"
                  rel="noreferrer"
                >
                  Open quiz page <ArrowRight size={15} />
                </Link>
                <button
                  className="button button-primary"
                  disabled={busy || detailLoading || !!detailError}
                  onClick={async () => {
                    if (await onChoose(selected.id)) close();
                  }}
                >
                  {busy ? 'Loading…' : 'Load into room'} <ArrowRight size={16} />
                </button>
              </div>
              {actionError && (
                <p className="form-error" role="alert">
                  {actionError}
                </p>
              )}
            </>
          ) : (
            <p className="quiz-browser-message">Select a quiz to preview it here.</p>
          )}
        </section>
      </div>
    </Modal>
  );
}
