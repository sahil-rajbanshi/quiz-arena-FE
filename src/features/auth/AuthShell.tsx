import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Link2, Trophy, Users, Zap } from 'lucide-react';
import { Logo } from '../../components/ui/Logo';

interface AuthShellProps {
  eyebrow: string;
  title: string;
  subtitle: ReactNode;
  children: ReactNode;
  footer: ReactNode;
}

const HIGHLIGHTS = [
  {
    icon: Zap,
    title: 'Speed earns points',
    text: 'Correct answers score more the faster you lock them in.',
  },
  {
    icon: Users,
    title: 'Hosts run the show',
    text: 'Start when everyone is in, then watch the leaderboard live.',
  },
  {
    icon: Link2,
    title: 'One link to join',
    text: 'Share an invite link — players join in seconds on any device.',
  },
];

export function AuthShell({ eyebrow, title, subtitle, children, footer }: AuthShellProps) {
  return (
    <div className="auth-page container">
      <div className="auth-card">
        <aside className="auth-aside">
          <div className="auth-aside__glow" aria-hidden="true" />
          <Logo />
          <div className="auth-aside__copy">
            <p className="eyebrow">Live multiplayer trivia</p>
            <h2>Quiz night, anywhere.</h2>
            <p>
              Build a quiz, open a room and watch friends battle for the top of the leaderboard in
              real time.
            </p>
          </div>
          <ul className="auth-aside__list">
            {HIGHLIGHTS.map(({ icon: Icon, title: itemTitle, text }) => (
              <li key={itemTitle}>
                <span className="auth-aside__icon">
                  <Icon size={18} aria-hidden="true" />
                </span>
                <div>
                  <strong>{itemTitle}</strong>
                  <span>{text}</span>
                </div>
              </li>
            ))}
          </ul>
          <div className="auth-aside__trophy" aria-hidden="true">
            <Trophy size={120} strokeWidth={1.1} />
          </div>
        </aside>

        <section className="auth-main">
          <div className="auth-main__head">
            <p className="eyebrow">{eyebrow}</p>
            <h1>{title}</h1>
            <p className="auth-main__subtitle">{subtitle}</p>
          </div>
          {children}
          <div className="auth-main__footer">{footer}</div>
          <p className="auth-main__back">
            <Link to="/">← Back to home</Link>
          </p>
        </section>
      </div>
    </div>
  );
}
