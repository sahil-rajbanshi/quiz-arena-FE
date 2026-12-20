import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  Hash,
  LogIn,
  LogOut,
  RefreshCw,
  SearchX,
  Trash2,
  Trophy,
} from 'lucide-react';
import { roomsApi } from '../../api/client';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { CopyButton } from '../../components/ui/CopyButton';
import { LogoMark } from '../../components/ui/Logo';
import { Spinner } from '../../components/ui/Spinner';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { useAsyncData } from '../../hooks/useAsyncData';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { describeError, isApiError } from '../../lib/errors';
import { normalizeRoomCode, ROOM_CODE_PATTERN } from '../../lib/validation';
import { FinishedView } from './FinishedView';
import { InterludeView } from './InterludeView';
import { LobbyView } from './LobbyView';
import { QuestionView } from './QuestionView';
import {
  ClosedView,
  JoinErrorView,
  JoinGate,
  RoomLoading,
  RoomMessage,
} from './RoomGate';
import { useRoomSocket } from './useRoomSocket';

/**
 * One page for both `/join/:code` (invite links) and `/rooms/:code` (direct):
 *
 * - loads the public REST preview first (never reveals the token or questions)
 * - auto-joins the host, active-game reconnects, valid-invite visitors and
 *   seats this tab already took; everyone else gets a Join button
 * - finished rooms reload through REST because `room:join` is closed to them
 * - unmounting only disconnects the socket (never emits `room:leave`, which
 *   would give up the seat or transfer the host on a simple refresh)
 */
export function RoomPage() {
  const params = useParams<{ code: string }>();
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { user, isAuthenticated } = useAuth();
  const toast = useToast();

  const rawCode = params.code ?? '';
  const code = normalizeRoomCode(rawCode);
  const codeValid = ROOM_CODE_PATTERN.test(code);
  const inviteToken = searchParams.get('t')?.trim() || undefined;
  const nextPath = `${location.pathname}${location.search}`;

  const previewQuery = useAsyncData(
    (signal) => roomsApi.preview(code, inviteToken, signal),
    [code, inviteToken],
    { enabled: codeValid },
  );
  const preview = previewQuery.data?.room ?? null;
  const previewReload = previewQuery.reload;

  const [requestedJoin, setRequestedJoin] = useState(false);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [topBusy, setTopBusy] = useState(false);

  const joinedFlagKey = `quiz-arena.joined.${code}`;
  const hasJoinedFlag = useMemo(() => {
    try {
      return sessionStorage.getItem(joinedFlagKey) === '1';
    } catch {
      return false;
    }
  }, [joinedFlagKey]);

  // Reset page-local state when navigating between rooms.
  useEffect(() => {
    setRequestedJoin(false);
    setConfirmLeave(false);
    setConfirmCancel(false);
    setTopBusy(false);
  }, [code]);

  const inviteStatus = preview?.inviteStatus ?? 'none';
  const effectiveToken = inviteStatus === 'valid' ? inviteToken : undefined;

  const autoJoin = Boolean(
    preview &&
      isAuthenticated &&
      (preview.status === 'active' ||
        (preview.status === 'lobby' &&
          (preview.host.id === user?.id || preview.inviteStatus === 'valid' || hasJoinedFlag))),
  );
  const shouldConnect = Boolean(preview) && isAuthenticated && (autoJoin || requestedJoin);

  const {
    state,
    dispatch,
    joinState,
    joinError,
    connection,
    rejoinedAt,
    retry,
    leave,
    startGame,
    submitAnswer,
  } = useRoomSocket({ code, inviteToken: effectiveToken, active: shouldConnect });

  useDocumentTitle(
    preview?.quiz.title
      ? `${preview.quiz.title} · Room ${code}`
      : state.quizTitle
        ? `${state.quizTitle} · Room ${code}`
        : codeValid
          ? `Room ${code}`
          : 'Invalid room',
  );

  // Remember in this tab that we hold a seat, so a reload of /rooms/CODE (no
  // invite token in the URL) can rejoin automatically.
  useEffect(() => {
    if (joinState !== 'joined') return;
    try {
      sessionStorage.setItem(joinedFlagKey, '1');
    } catch {
      // sessionStorage can be unavailable; auto-join still works for hosts and invite links.
    }
  }, [joinState, joinedFlagKey]);

  // If a join fails because the room moved on (started, finished, cancelled),
  // refresh the preview so the page can switch to the finished / closed view.
  useEffect(() => {
    if (
      joinState === 'error' &&
      joinError &&
      (joinError.code === 'ROOM_NOT_JOINABLE' || joinError.code === 'ROOM_NOT_FOUND')
    ) {
      previewReload();
    }
  }, [joinState, joinError, previewReload]);

  // Reconnect feedback: the hook rejoins automatically after every reconnect.
  const joinedBeforeRef = useRef(false);
  const lastRejoinRef = useRef<number | null>(null);
  useEffect(() => {
    joinedBeforeRef.current = false;
    lastRejoinRef.current = null;
  }, [code]);
  useEffect(() => {
    if (joinState !== 'joined') return;
    if (joinedBeforeRef.current) {
      if (rejoinedAt && rejoinedAt !== lastRejoinRef.current) {
        lastRejoinRef.current = rejoinedAt;
        toast.info('Reconnected — you’re back in the room.');
      }
    }
    joinedBeforeRef.current = true;
  }, [joinState, rejoinedAt, toast]);

  // Host transfers (grace timer expired / host left / new host promoted).
  const prevHostRef = useRef<string | null>(null);
  useEffect(() => {
    if (!state.synced) {
      prevHostRef.current = null;
      return;
    }
    const prev = prevHostRef.current;
    if (prev && prev !== state.hostId) {
      if (state.hostId === state.you.id) toast.info('You’re now the host of this room.');
      else if (prev === state.you.id) toast.info('Host was transferred to another player.');
      else toast.info('The host has changed.');
    }
    prevHostRef.current = state.hostId;
  }, [state.synced, state.hostId, state.you.id, toast]);

  useEffect(() => {
    setConfirmLeave(false);
    setConfirmCancel(false);
  }, [state.phase]);

  const leaveRoom = useCallback(async () => {
    try {
      sessionStorage.removeItem(joinedFlagKey);
    } catch {
      // ignore
    }
    await leave();
    toast.info('You left the room.');
    navigate('/quizzes');
  }, [joinedFlagKey, leave, navigate, toast]);

  const cancelRoom = useCallback(async () => {
    await roomsApi.cancel(code);
    try {
      sessionStorage.removeItem(joinedFlagKey);
    } catch {
      // ignore
    }
    toast.success('Room cancelled.');
    navigate('/');
  }, [code, joinedFlagKey, navigate, toast]);

  const handleTopLeave = async () => {
    if (topBusy) return;
    setTopBusy(true);
    try {
      await leaveRoom();
    } catch (error) {
      toast.error(describeError(error));
      setTopBusy(false);
      setConfirmLeave(false);
    }
  };

  const handleTopCancel = async () => {
    if (topBusy) return;
    setTopBusy(true);
    try {
      await cancelRoom();
    } catch (error) {
      toast.error(describeError(error));
      setTopBusy(false);
      setConfirmCancel(false);
    }
  };

  // A manual join or a retry after an error both ask the socket hook for a fresh attempt.
  const requestJoin = () => {
    setRequestedJoin(true);
    retry();
  };

  const isLivePhase =
    shouldConnect &&
    state.synced &&
    (state.phase === 'question' || state.phase === 'interlude');
  const isParticipant = state.players.some((player) => player.userId === state.you.id);
  const roomTitle = preview?.quiz.title ?? (state.quizTitle || null);

  /* ------------------------------- Content ------------------------------- */

  let content: ReactNode;

  if (!codeValid) {
    content = (
      <RoomMessage
        tone="warning"
        icon={<Hash size={28} aria-hidden="true" />}
        title="That room code doesn’t look right"
        subtitle={`“${rawCode}” isn’t a valid room code. Room codes are exactly 6 letters or numbers — check the link or ask the host again.`}
        actions={
          <>
            <Link to="/" className="btn btn-primary btn-lg">
              Back home
            </Link>
            <Link to="/quizzes" className="btn btn-secondary btn-lg">
              Browse quizzes
            </Link>
          </>
        }
      />
    );
  } else if (!preview && previewQuery.loading) {
    content = <RoomLoading label="Looking up the room…" hint={`Checking room ${code}`} />;
  } else if (!preview && previewQuery.error) {
    if (isApiError(previewQuery.error) && previewQuery.error.code === 'ROOM_NOT_FOUND') {
      content = (
        <RoomMessage
          tone="warning"
          icon={<SearchX size={28} aria-hidden="true" />}
          title="Room not found"
          subtitle={`We couldn’t find a room with the code ${code}. It may have been cancelled, finished, or expired.`}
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
    } else {
      content = (
        <RoomMessage
          tone="danger"
          icon={<AlertCircle size={28} aria-hidden="true" />}
          title="Couldn’t look up the room"
          subtitle={describeError(previewQuery.error)}
          actions={
            <>
              <button type="button" className="btn btn-primary btn-lg" onClick={previewReload}>
                <RefreshCw size={17} aria-hidden="true" />
                Try again
              </button>
              <Link to="/quizzes" className="btn btn-secondary btn-lg">
                Browse quizzes
              </Link>
            </>
          }
        />
      );
    }
  } else if (preview) {
    if (state.synced && state.phase === 'finished' && state.finished) {
      content = (
        <FinishedView
          code={code}
          summary={state.finished}
          youId={state.you.id || user?.id || null}
          isHost={state.you.isHost}
        />
      );
    } else if (state.synced && state.phase === 'closed') {
      content = <ClosedView reason={state.closed?.reason ?? 'cancelled'} />;
    } else if (preview.status === 'finished') {
      if (!isAuthenticated || !user) {
        content = (
          <RoomMessage
            tone="primary"
            icon={<Trophy size={28} aria-hidden="true" />}
            title="This game has finished"
            subtitle={`Room ${code} wrapped up. Log in as its host or one of its players to see the final leaderboard and answer review.`}
            actions={
              <>
                <Link
                  to={`/login?next=${encodeURIComponent(nextPath)}`}
                  className="btn btn-primary btn-lg"
                >
                  <LogIn size={18} aria-hidden="true" />
                  Log in to view results
                </Link>
                <Link to="/quizzes" className="btn btn-secondary btn-lg">
                  Browse quizzes
                </Link>
              </>
            }
          />
        );
      } else {
        content = (
          <FinishedView
            code={code}
            summary={null}
            youId={user.id}
            isHost={preview.host.id === user.id}
            standalone
          />
        );
      }
    } else if (preview.status === 'cancelled') {
      content = <ClosedView reason="cancelled" />;
    } else if (!isAuthenticated) {
      content = (
        <JoinGate
          preview={preview}
          isAuthenticated={false}
          nextPath={nextPath}
          onJoin={requestJoin}
        />
      );
    } else if (joinState === 'error' && joinError) {
      content = <JoinErrorView error={joinError} onRetry={requestJoin} />;
    } else if (
      shouldConnect &&
      (!state.synced || joinState === 'joining' || joinState === 'idle')
    ) {
      content = (
        <RoomLoading
          label={state.synced ? 'Syncing the room…' : 'Joining the room…'}
          hint={autoJoin ? 'Taking your seat…' : 'Opening the lobby…'}
        />
      );
    } else if (!shouldConnect) {
      content = (
        <JoinGate
          preview={preview}
          isAuthenticated
          nextPath={nextPath}
          onJoin={requestJoin}
        />
      );
    } else if (state.synced) {
      switch (state.phase) {
        case 'lobby':
          content = (
            <LobbyView
              state={state}
              startGame={startGame}
              onCancelRoom={cancelRoom}
              onLeaveRoom={leaveRoom}
            />
          );
          break;
        case 'question':
          content = state.question ? (
            <QuestionView
              question={state.question}
              state={state}
              submitAnswer={submitAnswer}
              dispatch={dispatch}
              offline={connection !== 'connected'}
            />
          ) : (
            <RoomLoading label="Getting the question ready…" />
          );
          break;
        case 'interlude':
          content = <InterludeView state={state} />;
          break;
        case 'finished':
          content = state.finished ? (
            <FinishedView
              code={code}
              summary={state.finished}
              youId={state.you.id || user?.id || null}
              isHost={state.you.isHost}
            />
          ) : (
            <RoomLoading label="Tallying final scores…" />
          );
          break;
        case 'closed':
          content = <ClosedView reason={state.closed?.reason ?? 'cancelled'} />;
          break;
        default:
          content = <RoomLoading label="Connecting…" />;
      }
    } else {
      content = <RoomLoading label="Connecting…" />;
    }
  } else {
    content = <RoomLoading label="Connecting…" />;
  }

  return (
    <div className="room">
      <header className="room__top">
        <div className="room__top-inner">
          <div className="room__top-left">
            <Link to="/" className="room__logo" aria-label="Quiz Arena home">
              <LogoMark size={30} />
            </Link>
            <div className="room__top-title">
              <span className="room__top-quiz">{roomTitle ?? 'Quiz Arena room'}</span>
              {codeValid && (
                <span className="room__top-sub">
                  Room <code>{code}</code>
                </span>
              )}
            </div>
          </div>

          <div className="room__top-right">
            {codeValid && (
              <span className="room__code-chip">
                <span className="room__code-label">Code</span>
                <strong>{code}</strong>
                <CopyButton
                  text={code}
                  label="Copy"
                  copiedLabel="Copied"
                  className="btn btn-ghost btn-sm room__copy-btn"
                  toastMessage="Room code copied to clipboard."
                />
              </span>
            )}
            {shouldConnect &&
              state.synced &&
              joinState === 'joined' &&
              state.phase !== 'closed' && (
                <span
                  className={`conn-pill conn-pill--${
                    connection !== 'connected' ? 'retry' : state.phase === 'finished' ? 'done' : 'live'
                  }`}
                  role="status"
                >
                  <span className="conn-pill__dot" aria-hidden="true" />
                  {connection !== 'connected'
                    ? 'Reconnecting…'
                    : state.phase === 'finished'
                      ? 'Finished'
                      : 'Live'}
                </span>
              )}
            {isLivePhase &&
              (state.you.isHost ? (
                <button
                  type="button"
                  className="btn btn-ghost btn-sm room__top-action room__top-action--danger"
                  onClick={() => setConfirmCancel(true)}
                >
                  <Trash2 size={15} aria-hidden="true" />
                  Cancel room
                </button>
              ) : isParticipant ? (
                <button
                  type="button"
                  className="btn btn-ghost btn-sm room__top-action"
                  onClick={() => setConfirmLeave(true)}
                >
                  <LogOut size={15} aria-hidden="true" />
                  Leave game
                </button>
              ) : null)}
          </div>
        </div>
      </header>

      {shouldConnect &&
        state.synced &&
        joinState === 'joined' &&
        connection !== 'connected' && (
          <div className="room__banner" role="status">
            <Spinner size={15} />
            Connection interrupted — reconnecting to room {code}…
          </div>
        )}

      <main className="room__body">{content}</main>

      <ConfirmDialog
        open={confirmLeave}
        title="Leave this game?"
        confirmLabel="Leave game"
        tone="danger"
        busy={topBusy}
        onConfirm={() => void handleTopLeave()}
        onCancel={() => setConfirmLeave(false)}
      >
        Your score stays on the leaderboard, but you’ll stop receiving questions and won’t be able
        to answer the current one. You can rejoin with the room code while the game is running.
      </ConfirmDialog>

      <ConfirmDialog
        open={confirmCancel}
        title="Cancel this game?"
        confirmLabel="Cancel room"
        tone="danger"
        busy={topBusy}
        onConfirm={() => void handleTopCancel()}
        onCancel={() => setConfirmCancel(false)}
      >
        The room closes immediately and every player is disconnected. Scores from this game
        won’t be saved. This can’t be undone.
      </ConfirmDialog>
    </div>
  );
}
