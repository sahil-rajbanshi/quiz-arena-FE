import { Link } from 'react-router-dom';
import { ArrowLeft, Compass, Ghost } from 'lucide-react';
import { useDocumentTitle } from '../hooks/useDocumentTitle';

export function NotFoundPage() {
  useDocumentTitle('Page not found');

  return (
    <div className="page container not-found">
      <div className="not-found__card card">
        <div className="not-found__glow" aria-hidden="true" />
        <p className="not-found__code" aria-hidden="true">
          4<span>0</span>4
        </p>
        <div className="not-found__icon" aria-hidden="true">
          <Ghost size={30} />
        </div>
        <h1>This page buzzed in and left</h1>
        <p>
          The link might be broken, or the page moved. The good news: there are plenty of live
          quizzes waiting for you.
        </p>
        <div className="not-found__actions">
          <Link to="/" className="btn btn-primary btn-lg">
            <ArrowLeft size={17} aria-hidden="true" />
            Back to home
          </Link>
          <Link to="/quizzes" className="btn btn-secondary btn-lg">
            <Compass size={17} aria-hidden="true" />
            Browse quizzes
          </Link>
        </div>
      </div>
    </div>
  );
}
