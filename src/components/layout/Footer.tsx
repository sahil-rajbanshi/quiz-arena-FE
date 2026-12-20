import { Link } from 'react-router-dom';
import { useHealth } from '../../hooks/useHealth';
import { Logo } from '../ui/Logo';

export function Footer() {
  const { health, error } = useHealth(30_000);
  const online = health?.status === 'ok' && !error;

  return (
    <footer className="footer">
      <div className="container footer__inner">
        <div className="footer__brand">
          <Logo />
          <p>Live multiplayer trivia. Host a game, share one link, play together.</p>
        </div>
        <div className="footer__right">
          <nav className="footer__links" aria-label="Footer navigation">
            <Link to="/quizzes">Discover quizzes</Link>
            <Link to="/status">System status</Link>
          </nav>
          <Link
            to="/status"
            className={`health-pill ${online ? 'health-pill--ok' : error ? 'health-pill--down' : ''}`}
            title={
              online
                ? `API online · DB ping ${health?.dbPingMs ?? '—'} ms`
                : error
                  ? 'API unreachable'
                  : 'Checking API…'
            }
          >
            <span className="health-pill__dot" aria-hidden="true" />
            {online ? 'API online' : error ? 'API offline' : 'Checking API…'}
          </Link>
        </div>
      </div>
    </footer>
  );
}
