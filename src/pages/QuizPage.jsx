import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Users, Copy, Check } from 'lucide-react';
import { api } from '../lib/api';
import { TopicArt } from '../components/Artwork';
import { artKind, titleCase } from '../lib/samples';

export default function QuizPage({ open }) {
  const { id } = useParams();
  const [quiz, setQuiz] = useState(null);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    setQuiz(null);
    setError('');
    api('/quizzes/' + encodeURIComponent(id), { signal: controller.signal })
      .then((d) => setQuiz(d.quiz))
      .catch((e) => {
        if (e.name !== 'AbortError') setError(e.message);
      });
    return () => controller.abort();
  }, [id]);
  async function copy() {
    try {
      await navigator.clipboard.writeText(id);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setError('Copy unavailable. Select the quiz ID below.');
    }
  }
  return (
    <>
      <Link className="back-link" to="/explore">
        <ArrowLeft size={16} /> Explore quizzes
      </Link>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      {!quiz ? (
        !error && <p role="status">Loading quiz…</p>
      ) : (
        <section className="room-panel quiz-page">
          <div
            className={
              'detail-art quiz-illustration topic-' + artKind(quiz.category).replace(' ', '-')
            }
          >
            <TopicArt kind={artKind(quiz.category)} />
          </div>
          <p className="muted">
            {titleCase(quiz.category)} · {quiz.questionCount} questions
          </p>
          <h1>{quiz.title}</h1>
          <p>{quiz.description || 'A quiz ready for your next live game.'}</p>
          <div className="quiz-id">
            <span>Quiz ID</span>
            <code>{id}</code>
            <button className="icon-button" onClick={copy} aria-label="Copy quiz ID">
              {copied ? <Check size={16} /> : <Copy size={16} />}
            </button>
          </div>
          <button className="button button-primary" onClick={() => open({ type: 'host', quiz })}>
            <Users size={16} /> Host this quiz
          </button>
        </section>
      )}
    </>
  );
}
