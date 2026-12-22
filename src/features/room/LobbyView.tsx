import { useEffect, useRef, useState } from 'react';
import {
  Eye,
  Gamepad2,
  Info,
  Link2,
  LogOut,
  Play,
  ShieldAlert,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import { Alert } from '../../components/ui/Alert';
import { Avatar } from '../../components/ui/Avatar';
import { Badge } from '../../components/ui/Badge';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { CopyButton } from '../../components/ui/CopyButton';
import { EmptyState } from '../../components/ui/EmptyState';
import { Spinner } from '../../components/ui/Spinner';
import { useToast } from '../../context/ToastContext';
import { describeError } from '../../lib/errors';
import { cancelAnimation, enter, scramble } from '../../lib/motion';
import type { AckResponse, GameStartData, HostPlayData } from '../../types/socket';
import type { RoomGameState } from './roomReducer';
import { InvitePanel } from './InvitePanel';

interface LobbyViewProps {
  state: RoomGameState;
  startGame: () => Promise<AckResponse<GameStartData>>;
  setHostPlay?: (playing: boolean) => Promise<AckResponse<HostPlayData>>;
  /** Cancels the room over REST and navigates away on success. Throws on failure. */
  onCancelRoom: () => Promise<void>;
  /** Emits room:leave and navigates away. Throws on failure. */
  onLeaveRoom: () => Promise<void>;
}

function startErrorMessage(code: string, message: string): string {
  switch (code) {
    case 'NOT_ENOUGH_PLAYERS':
      return 'At least one player needs to be in the lobby before you can start.';
    case 'NOT_HOST':
      return 'Only the host can start the game.';
    case 'ROOM_NOT_STARTABLE':
      return 'This room can’t be started right now — it may already be in progress.';
    case 'QUIZ_UNAVAILABLE':
      return 'The quiz behind this room is no longer available, so it can’t be started.';
    case 'RATE_LIMITED':
      return 'Slow down a moment — try starting the game again in a few seconds.';
    case 'NOT_IN_ROOM':
      return 'You are not connected to the room. Reconnecting may help.';
    case 'OFFLINE':
    case 'TIMEOUT':
    case 'NETWORK_ERROR':
      return 'Lost connection to the room. Hold on while we reconnect, then try again.';
    default:
      return message || 'Could not start the game. Please try again.';
  }
}

export function LobbyView({
  state,
  startGame,
  setHostPlay,
  onCancelRoom,
  onLeaveRoom,
}: LobbyViewProps) {
  const toast = useToast();
  const [starting, setStarting] = useState(false);
  const [togglingPlay, setTogglingPlay] = useState(false);
  const [startError, setStartError] = useState<string | null>(null);
  const [leaving, setLeaving] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const mountedRef = useRef(true);
  const rosterRef = useRef<HTMLUListElement>(null);
  const codeRef = useRef<HTMLElement>(null);
  const seenRosterRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  // Clear stale start errors whenever the room changes (someone joins/leaves).
  useEffect(() => {
    setStartError(null);
  }, [state.players.length, state.hostId]);

  // New roster rows ease in as players take their seats; existing rows stay put.
  const rosterKey = state.players.map((player) => player.userId).join('|');
  useEffect(() => {
    const list = rosterRef.current;
    if (!list) return;
    const fresh = Array.from(list.querySelectorAll<HTMLElement>('.roster__row')).filter(
      (row) => !seenRosterRef.current.has(row.dataset.userId ?? ''),
    );
    if (fresh.length === 0) return;
    const markSeen = () => {
      fresh.forEach((row) => seenRosterRef.current.add(row.dataset.userId ?? ''));
    };
    const animation = enter(fresh, {
      y: 10,
      duration: 320,
      step: 45,
      ease: 'outCubic',
      onComplete: markSeen,
    });
    if (!animation) markSeen();
    return () => cancelAnimation(animation);
  }, [rosterKey]);

  // Decode the room code on arrival so the share code is the star of the lobby.
  useEffect(() => {
    const animation = scramble(codeRef.current, {
      text: state.code,
      duration: 950,
      delay: 220,
      chars: 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789',
      cursor: '_',
      revealRate: 48,
      settleRate: 22,
      ariaLabel: state.code,
    });
    return () => cancelAnimation(animation);
  }, [state.code]);

  const isHost = state.you.isHost;
  const players = state.players;
  const online = players.filter((player) => player.connected).length;
  const seatsLeft = Math.max(0, state.settings.maxPlayers - players.length);
  const hostPlayer = players.find((player) => player.userId === state.hostId) ?? null;
  const isHostPlayer = Boolean(hostPlayer && hostPlayer.userId === state.you.id);

  const handleStart = async () => {
    if (starting) return;
    setStarting(true);
    setStartError(null);
    try {
      const result = await startGame();
      if (!result.ok) {
        const message = startErrorMessage(result.error.code, result.error.message);
        if (mountedRef.current) setStartError(message);
        toast.error(message);
      }
      // On success the server broadcasts game:started, which swaps the view.
    } finally {
      if (mountedRef.current) setStarting(false);
    }
  };

  const handleToggleHostPlay = async () => {
    if (!setHostPlay || togglingPlay) return;
    setTogglingPlay(true);
    try {
      const nextPlaying = !isHostPlayer;
      const result = await setHostPlay(nextPlaying);
      if (result.ok) {
        toast.info(
          result.data.playing
            ? 'You joined the player roster for this round.'
            : 'Switched back to observer mode.',
        );
      } else {
        toast.error(
          result.error.code === 'ROOM_FULL'
            ? 'The room is full — raise max players or ask someone to leave first.'
            : result.error.message || 'Could not update host play mode.',
        );
      }
    } finally {
      if (mountedRef.current) setTogglingPlay(false);
    }
  };

  const handleLeave = async () => {
    if (leaving) return;
    setLeaving(true);
    try {
      await onLeaveRoom();
    } catch (error) {
      toast.error(describeError(error));
      if (mountedRef.current) setLeaving(false);
    }
  };

  const handleCancel = async () => {
    if (cancelling) return;
    setCancelling(true);
    try {
      await onCancelRoom();
    } catch (error) {
      toast.error(describeError(error));
      if (mountedRef.current) {
        setCancelling(false);
        setConfirmCancel(false);
      }
    }
  };

  return (
    <div className="lobby">
      <section className="lobby-banner card">
        <div className="lobby-banner__glow" aria-hidden="true" />
        <div className="lobby-banner__copy">
          <Badge tone="success" icon={<span className="live-dot" aria-hidden="true" />}>
            Lobby open
          </Badge>
          <h1 className="lobby-banner__title">{state.quizTitle || 'Quiz lobby'}</h1>
          <p className="lobby-banner__sub">
            {players.length === 0
              ? 'Waiting for the first player to join…'
              : seatsLeft === 0
                ? `${players.length} of ${state.settings.maxPlayers} seats filled — the room is full.`
                : `${players.length} of ${state.settings.maxPlayers} seats filled · ${online} online.`}
          </p>
          <div className="lobby-banner__code">
            <span className="lobby-banner__code-label">Room code</span>
            <code ref={codeRef} className="lobby-banner__code-value">{state.code}</code>
            <CopyButton
              text={state.code}
              label="Copy code"
              copiedLabel="Copied!"
              className="btn btn-ghost btn-sm"
              toastMessage="Room code copied to clipboard."
            />
          </div>
          {isHost && (
            <p className="lobby-banner__hint">
              <ShieldAlert size={15} aria-hidden="true" />
              {isHostPlayer
                ? 'You’re hosting and playing — you’ll answer on this screen like everyone else.'
                : 'You’re the host. You’ll watch the game live and never appear on the leaderboard.'}
            </p>
          )}
        </div>

        <div className="lobby-banner__side">
          {isHost ? (
            <>
              <button
                type="button"
                className="btn btn-primary btn-lg btn-block"
                onClick={() => void handleStart()}
                disabled={starting || players.length === 0}
              >
                {starting ? <Spinner size={19} /> : <Play size={19} aria-hidden="true" />}
                {starting ? 'Starting…' : 'Start game'}
              </button>
              <p className="hint lobby-banner__side-hint">
                {players.length === 0
                  ? 'At least one player must join before you can start.'
                  : 'Every screen switches to the first question at once.'}
              </p>
              {setHostPlay && (
                <button
                  type="button"
                  className="btn btn-secondary btn-sm btn-block"
                  onClick={() => void handleToggleHostPlay()}
                  disabled={togglingPlay || starting}
                >
                  {togglingPlay ? (
                    <Spinner size={15} />
                  ) : isHostPlayer ? (
                    <Eye size={15} aria-hidden="true" />
                  ) : (
                    <Gamepad2 size={15} aria-hidden="true" />
                  )}
                  {isHostPlayer ? 'Switch to watching' : 'Play in this room'}
                </button>
              )}
              <button
                type="button"
                className="btn btn-ghost btn-sm lobby-banner__cancel"
                onClick={() => setConfirmCancel(true)}
                disabled={cancelling}
              >
                <Trash2 size={15} aria-hidden="true" />
                {state.persistent ? 'Stop room' : 'Cancel room'}
              </button>
            </>
          ) : (
            <>
              <div className="lobby-waiting" role="status">
                <Spinner size={20} />
                <div>
                  <strong>
                    {hostPlayer
                      ? `Waiting for ${hostPlayer.username} to start`
                      : 'Waiting for the host to start'}
                  </strong>
                  <span>You’re in. The first question appears here for everyone at the same moment.</span>
                </div>
              </div>
              <button
                type="button"
                className="btn btn-secondary btn-block"
                onClick={() => void handleLeave()}
                disabled={leaving}
              >
                {leaving ? <Spinner size={16} /> : <LogOut size={16} aria-hidden="true" />}
                {leaving ? 'Leaving…' : 'Leave room'}
              </button>
            </>
          )}
        </div>
      </section>

      {startError && (
        <Alert tone="error" title="Game not started" onDismiss={() => setStartError(null)}>
          {startError}
        </Alert>
      )}

      {isHost ? (
        <InvitePanel code={state.code} />
      ) : (
        <section className="card invite-panel invite-panel--player">
          <div className="invite-panel__head">
            <div>
              <h2 className="invite-panel__title">
                <Link2 size={18} aria-hidden="true" />
                Invite friends
              </h2>
              <p className="invite-panel__sub">
                Share the room code <strong>{state.code}</strong> with friends — they enter it on
                the home page to join this lobby.
              </p>
            </div>
            <CopyButton
              text={state.code}
              label="Copy code"
              copiedLabel="Copied!"
              className="btn btn-secondary btn-sm"
              toastMessage="Room code copied to clipboard."
            />
          </div>
        </section>
      )}

      <div className="lobby-grid">
        <section className="card lobby-roster" aria-labelledby="lobby-roster-title">
          <header className="card-head">
            <h2 id="lobby-roster-title">
              <Users size={18} aria-hidden="true" />
              Players
              <Badge tone="neutral">
                {players.length} / {state.settings.maxPlayers}
              </Badge>
            </h2>
            <span className="lobby-roster__online">
              <span className="live-dot" aria-hidden="true" />
              {online} online
            </span>
          </header>

          {players.length === 0 ? (
            <EmptyState
              icon={<UserPlus size={26} aria-hidden="true" />}
              title="No players yet"
              message={
                isHost
                  ? 'Share the invite link above. Players show up here the moment they join — no need to refresh.'
                  : 'Invite friends with the room code.'
              }
            />
          ) : (
            <ul className="roster" ref={rosterRef}>
              {players.map((player, index) => {
                const isSelf = player.userId === state.you.id;
                const isHostPlayer = player.userId === state.hostId;
                return (
                  <li
                    key={player.userId}
                    data-user-id={player.userId}
                    className={`roster__row${isSelf ? ' is-me' : ''}${player.connected ? '' : ' is-offline'}`}
                  >
                    <span className="roster__index">{index + 1}</span>
                    <Avatar username={player.username} seed={player.userId} size={40} />
                    <div className="roster__name">
                      <strong>{player.username}</strong>
                      <span>{isSelf ? 'That’s you' : isHostPlayer ? 'Room host' : 'Ready to play'}</span>
                    </div>
                    <div className="roster__badges">
                      {isHostPlayer && <Badge tone="accent">Host</Badge>}
                      {isSelf && !isHostPlayer && <Badge tone="primary">You</Badge>}
                      <span className={`presence${player.connected ? ' presence--on' : ''}`}>
                        {player.connected ? 'Online' : 'Reconnecting…'}
                      </span>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <aside className="card lobby-how" aria-labelledby="lobby-how-title">
          <header className="card-head">
            <h2 id="lobby-how-title">
              <Info size={18} aria-hidden="true" />
              How it works
            </h2>
          </header>
          <ol className="lobby-steps">
            <li>
              <span>1</span>
              <div>
                <strong>Players join</strong>
                <p>Up to {state.settings.maxPlayers} players can take a seat while the room is in the lobby.</p>
              </div>
            </li>
            <li>
              <span>2</span>
              <div>
                <strong>Host starts</strong>
                <p>Every screen shows the same question at the same moment.</p>
              </div>
            </li>
            <li>
              <span>3</span>
              <div>
                <strong>Answer fast</strong>
                <p>Correct answers score more points the quicker you lock them in.</p>
              </div>
            </li>
            <li>
              <span>4</span>
              <div>
                <strong>Podium</strong>
                <p>The live leaderboard crowns the winner after the last question.</p>
              </div>
            </li>
          </ol>
          <p className="hint lobby-how__hint">
            You can reload or switch tabs — you&apos;ll rejoin the same seat automatically.
            {state.settings.interludeSec > 0
              ? ` There’s a ${state.settings.interludeSec}-second pause between questions.`
              : ' Questions roll straight into the next one.'}
          </p>
        </aside>
      </div>

      <ConfirmDialog
        open={confirmCancel}
        title="Cancel this room?"
        confirmLabel="Cancel room"
        tone="danger"
        busy={cancelling}
        onConfirm={() => void handleCancel()}
        onCancel={() => setConfirmCancel(false)}
      >
        Everyone in the lobby will be disconnected and the room code will stop working. This can’t
        be undone.
      </ConfirmDialog>
    </div>
  );
}
