import { Link } from 'react-router-dom';

interface LogoProps {
  /** Hide the wordmark (e.g. in tight top bars). */
  markOnly?: boolean;
  className?: string;
  to?: string;
}

export function LogoMark({ size = 34 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      role="img"
      aria-label="Quiz Arena"
      className="logo-mark"
    >
      <defs>
        <linearGradient id="logo-gradient" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#8b7bff" />
          <stop offset="1" stopColor="#ff6bb5" />
        </linearGradient>
      </defs>
      <rect x="2" y="2" width="60" height="60" rx="17" fill="url(#logo-gradient)" />
      <path d="M35.5 11 17.5 36.5h11.8L26.8 53 46.5 26H33.4l2.1-15Z" fill="#0c0b21" />
    </svg>
  );
}

export function Logo({ markOnly = false, className = '', to = '/' }: LogoProps) {
  return (
    <Link to={to} className={`logo ${className}`.trim()} aria-label="Quiz Arena home">
      <LogoMark />
      {!markOnly && (
        <span className="logo__word">
          Quiz<span>Arena</span>
        </span>
      )}
    </Link>
  );
}
