import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  Ban,
  Clock3,
  DoorOpen,
  ListChecks,
  LogIn,
  Plus,
  RefreshCw,
  TimerOff,
  Trash2,
  UserPlus,
  UserRound,
  Users,
} from 'lucide-react';
import { Alert } from '../../components/ui/Alert';
import { Badge } from '../../components/ui/Badge';
import { Spinner } from '../../components/ui/Spinner';
import { describeError, isApiError } from '../../lib/errors';
import { formatDate } from '../../lib/format';
import type { RoomPreview } from '../../types/api';

/* ------------------------------- Shared shell ------------------------------ */

interface RoomMessageProps {
  icon: ReactNode;
  tone?: 'primary' | 'danger' | 'warning' | 'accent';
  title: string;
  subtitle?: ReactNode;
  actions?: ReactNode;
  children?: ReactNode;
}

export function RoomMessage({
  icon,
  tone = 'primary',
  title,
  subtitle,
  actions,
  children,
}: RoomMessageProps) {
  return (
    <div className="room-gate">
      <div className={`room-gate__card card room-gate__card--${tone}`}>
        <div className="room-gate__icon" aria-hidden="true">
          {icon}
        </div>
        <h1 className="room-gate__title">{title}</h1>
        {subtitle && <p className="room-gate__subtitle">{subtitle}</p>}
        {children}
        {actions && <div className="room-gate__actions">{actions}</div>}
      </div>
    </div>
  );
}

export function RoomLoading({ label, hint }: { label: string; hint?: string }) {
  return (
    <div className="room-loading" role="status" aria-live="polite">
      <div className="room-loading__ring">
        <Spinner size={34} label={label} />
      </div>
      <p className="room-loading__label">{label}</p>
      {hint && <p className="room-loading__hint">{hint}</p>}
    </div>
  );
}

/* -------------------------------- Pre-join -------------------------------- */

interface JoinGateProps {
  preview: RoomPreview;
  isAuthenticated: boolean;
  /** Path + search to return to after login/registration. */
  nextPath: string;
  joining?: boolean;
  onJoin: () => void;
}

const STATUS_LABELS: Record<RoomPreview['status'], string> = {
  lobby: 'Lobby open',
  active: 'Game in progress',
  finished: 'Finished',
  cancelled: 'Cancelled',
  expired: 'Time limit reached',
};

/**
 * Public room preview shown before the socket joins: used for guests, for
 * open-lobby visitors on /rooms/:code, and as a fallback when an invite link
 * is expired or invalid.
 */
export function JoinGate({ preview, isAuthenticated, nextPath, joining = false, onJoin }: JoinGateProps) {
  const next = encodeURIComponent(nextPath);
  const statusTone =
    preview.status === 'lobby' ? 'success' : preview.status === 'active' ? 'warning' : 'neutral';
  const isLobby = preview.status === 'lobby';
  const full = isLobby && !preview.joinable;
  const inviteExpired = preview.inviteStatus === 'expired';
  const inviteInvalid = preview.inviteStatus === 'invalid';
  const loginTo = `/login?next=${next}`;
  const registerTo = `/register?next=${next}`;

  return (
    <div className="room-gate">
      <div className="room-gate__card room-gate__card--primary card">
        <div className="room-gate__badges">
          <Badge tone="primary">Room {preview.code}</Badge>
          <Badge tone={statusTone}>{STATUS_LABELS[preview.status]}</Badge>
        </div>

        <p className="eyebrow room-gate__eyebrow">
          {preview.quiz.category ? `${preview.quiz.category} · Live trivia` : 'Live multiplayer trivia'}
        </p>
        <h1 className="room-gate__title">{preview.quiz.title ?? 'Live quiz room'}</h1>

        <dl className="room-facts">
          <div>
            <dt>
              <UserRound size={15} aria-hidden="true" />
              Host
            </dt>
            <dd>
              {preview.host.id && preview.host.username ? (
                <Link to={`/users/${preview.host.id}`}>{preview.host.username}</Link>
              ) : (
                'Unknown'
              )}
            </dd>
          </div>
          <div>
            <dt>
              <Users size={15} aria-hidden="true" />
              Players
            </dt>
            <dd>
              {preview.players.count} <span>/ {preview.players.max}</span>
            </dd>
          </div>
          <div>
            <dt>
              <ListChecks size={15} aria-hidden="true" />
              Format
            </dt>
            <dd>Live multiplayer quiz</dd>
          </div>
          <div>
            <dt>
              <Clock3 size={15} aria-hidden="true" />
              Opened
            </dt>
            <dd>{formatDate(preview.createdAt)}</dd>
          </div>
        </dl>

        {preview.status === 'active' && (
          <Alert tone="info" title={isAuthenticated ? 'This game is already in progress' : 'This game is in progress'}>
            {isAuthenticated
              ? 'Players who are already in the game reconnect automatically. New players can join once this one wraps up.'
              : 'Already playing? Log in with the account you joined with and you’ll reconnect to your seat.'}
          </Alert>
        )}

        {isLobby && inviteExpired && (
          <Alert tone="warning" title="This invite link has expired">
            {preview.joinable
              ? 'The host can generate a fresh link. In the meantime this lobby is open, so you can still join below.'
              : 'Ask the host to generate a fresh invite link from the lobby.'}
          </Alert>
        )}

        {isLobby && inviteInvalid && (
          <Alert tone="warning" title="This invite link isn’t valid">
            {preview.joinable
              ? 'The host may have generated a new link. This lobby is open, so you can still join below.'
              : 'Ask the host for the latest invite link.'}
          </Alert>
        )}

        {full && (
          <Alert tone="warning" title="This room is full">
            All {preview.players.max} seats are taken. Ask the host to open another room.
          </Alert>
        )}

        <div className="room-gate__actions">
          {!isAuthenticated ? (
            <>
              <Link to={loginTo} className="btn btn-primary btn-lg">
                <LogIn size={18} aria-hidden="true" />
                {isLobby ? 'Log in to join' : 'Log in to reconnect'}
              </Link>
              <Link to={registerTo} className="btn btn-secondary btn-lg">
                <UserPlus size={18} aria-hidden="true" />
                Create account
              </Link>
            </>
          ) : isLobby && preview.joinable ? (
            <button type="button" className="btn btn-primary btn-lg" onClick={onJoin} disabled={joining}>
              {joining ? <Spinner size={18} /> : <Users size={18} aria-hidden="true" />}
              {joining ? 'Joining…' : inviteExpired || inviteInvalid ? 'Join open lobby' : 'Join room'}
            </button>
          ) : isLobby && full ? (
            <button type="button" className="btn btn-secondary btn-lg" disabled>
              Room full
            </button>
          ) : (
            <Link to="/quizzes" className="btn btn-primary btn-lg">
              Find another quiz
            </Link>
          )}
        </div>

        {!isAuthenticated && (
          <p className="hint room-gate__hint">
            You need a free account to take a seat in a live room — it takes about ten seconds.
          </p>
        )}
      </div>

      <p className="room-gate__foot">
        <Link to="/quizzes" className="room-gate__back">
          <ArrowLeft size={15} aria-hidden="true" />
          Browse public quizzes
        </Link>
      </p>
    </div>
  );
}

/* ------------------------------- Join errors ------------------------------ */

interface JoinErrorCopy {
  tone: 'danger' | 'warning' | 'primary';
  title: string;
  message: string;
}

function joinErrorCopy(code: string, fallback: string): JoinErrorCopy {
  switch (code) {
    case 'ROOM_FULL':
      return {
        tone: 'warning',
        title: 'This room is full',
        message: 'Every seat in this lobby is taken. Ask the host to open a new room or free up a spot.',
      };
    case 'ROOM_NOT_JOINABLE':
      return {
        tone: 'warning',
        title: 'This room isn’t accepting players',
        message: 'The game may already be in progress or has finished. Join the next one — or host your own quiz.',
      };
    case 'ROOM_TIME_EXPIRED':
      return {
        tone: 'warning',
        title: 'Room time limit reached',
        message: 'Ask the host to add more time to reopen this room.',
      };
    case 'INVITE_EXPIRED':
      return {
        tone: 'warning',
        title: 'Invite link expired',
        message: 'Ask the host for a fresh link, then try again.',
      };
    case 'INVITE_INVALID':
      return {
        tone: 'warning',
        title: 'Invite link isn’t valid',
        message: 'The host may have generated a new link. Ask them for the latest one.',
      };
    case 'ROOM_NOT_FOUND':
      return {
        tone: 'warning',
        title: 'Room not found',
        message: 'Double-check the 6-character code — rooms close when the game ends or the host cancels.',
      };
    case 'AUTH_EXPIRED':
    case 'AUTH_INVALID':
    case 'AUTH_MISSING':
      return {
        tone: 'warning',
        title: 'Please log in again',
        message: 'Your session ended before you could join the room.',
      };
    case 'RATE_LIMITED':
      return {
        tone: 'warning',
        title: 'Slow down a moment',
        message: fallback || 'You are joining rooms too quickly. Wait a few seconds and try again.',
      };
    default:
      return { tone: 'danger', title: 'Could not join the room', message: fallback };
  }
}

interface JoinErrorViewProps {
  error: unknown;
  onRetry: () => void;
}

export function JoinErrorView({ error, onRetry }: JoinErrorViewProps) {
  const code = isApiError(error) ? error.code : 'UNKNOWN';
  const copy = joinErrorCopy(code, describeError(error));
  const isAuth = code.startsWith('AUTH_');

  return (
    <RoomMessage
      tone={copy.tone}
      icon={code === 'ROOM_NOT_FOUND' ? <Ban size={28} aria-hidden="true" /> : <Users size={28} aria-hidden="true" />}
      title={copy.title}
      subtitle={copy.message}
      actions={
        <>
          <button type="button" className="btn btn-primary btn-lg" onClick={onRetry}>
            <RefreshCw size={17} aria-hidden="true" />
            {isAuth ? 'Try again' : 'Try again'}
          </button>
          <Link to="/quizzes" className="btn btn-secondary btn-lg">
            Browse quizzes
          </Link>
        </>
      }
    >
      <p className="room-gate__foot room-gate__foot--inline">
        <Link to="/" className="room-gate__back">
          <ArrowLeft size={15} aria-hidden="true" />
          Back to home
        </Link>
      </p>
    </RoomMessage>
  );
}

/* ------------------------------ Closed room ------------------------------- */

interface ClosedCopy {
  icon: ReactNode;
  title: string;
  message: string;
}

const CLOSED_COPY: Record<string, ClosedCopy> = {
  cancelled: {
    icon: <Ban size={28} aria-hidden="true" />,
    title: 'Room cancelled',
    message: 'The host closed this room, so the game is off. Why not host one of your own?',
  },
  host_left: {
    icon: <DoorOpen size={28} aria-hidden="true" />,
    title: 'The host left',
    message: 'Nobody else was around to take over, so this lobby closed.',
  },
  expired: {
    icon: <TimerOff size={28} aria-hidden="true" />,
    title: 'Room expired',
    message: 'This lobby sat empty for too long and was closed automatically.',
  },
};

export function ClosedView({ reason }: { reason: string }) {
  const copy = CLOSED_COPY[reason] ?? {
    icon: <Ban size={28} aria-hidden="true" />,
    title: 'Room closed',
    message: 'This room is no longer available.',
  };

  return (
    <RoomMessage
      tone="warning"
      icon={copy.icon}
      title={copy.title}
      subtitle={copy.message}
      actions={
        <>
          <Link to="/quizzes" className="btn btn-primary btn-lg">
            Browse quizzes
          </Link>
          <Link to="/" className="btn btn-secondary btn-lg">
            Back home
          </Link>
        </>
      }
    />
  );
}

/* ------------------------------ Expired room ------------------------------ */

interface ExpiredViewProps {
  code: string;
  isHost: boolean;
  extending?: boolean;
  onExtend?: (addMinutes: number) => void;
  onOpenCustomExtend?: () => void;
  onStopRoom?: () => void;
}

export function ExpiredView({
  code,
  isHost,
  extending = false,
  onExtend,
  onOpenCustomExtend,
  onStopRoom,
}: ExpiredViewProps) {
  return (
    <RoomMessage
      tone="warning"
      icon={<TimerOff size={28} aria-hidden="true" />}
      title="Room time limit reached"
      subtitle={
        isHost
          ? `Room ${code} is paused. Add more time to keep using it, or stop the room to close it permanently.`
          : `Room ${code} has reached its time limit. Stay on this page — if the host adds more time, you’ll be back in automatically.`
      }
      actions={
        isHost ? (
          <>
            {onExtend && (
              <div className="expired-extend-row">
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => onExtend(15)}
                  disabled={extending}
                >
                  {extending ? <Spinner size={16} /> : <Plus size={16} aria-hidden="true" />}
                  +15 min
                </button>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => onExtend(30)}
                  disabled={extending}
                >
                  +30 min
                </button>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => onExtend(60)}
                  disabled={extending}
                >
                  +1 hour
                </button>
                {onOpenCustomExtend && (
                  <button
                    type="button"
                    className="btn btn-ghost"
                    onClick={onOpenCustomExtend}
                    disabled={extending}
                  >
                    Custom…
                  </button>
                )}
              </div>
            )}
            {onStopRoom && (
              <button
                type="button"
                className="btn btn-danger"
                onClick={onStopRoom}
                disabled={extending}
              >
                <Trash2 size={16} aria-hidden="true" />
                Stop room
              </button>
            )}
          </>
        ) : (
          <>
            <Link to="/quizzes" className="btn btn-primary btn-lg">
              Browse quizzes
            </Link>
            <Link to="/" className="btn btn-secondary btn-lg">
              Back home
            </Link>
          </>
        )
      }
    />
  );
}
