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
  Eye,
  Gamepad2,
  Hash,
  LogIn,
  LogOut,
  MessageSquare,
  RefreshCw,
  SearchX,
  Trash2,
  Trophy,
  User,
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
import { pop } from '../../lib/motion';
import { normalizeRoomCode, ROOM_CODE_PATTERN } from '../../lib/validation';
import { FinishedView } from './FinishedView';
import { InterludeView } from './InterludeView';
import { LobbyView } from './LobbyView';
import { QuestionView } from './QuestionView';
import { RoomChatPanel } from './RoomChatPanel';
import { ExtendRoomModal, RoomTimeChip } from './RoomTimeControl';
import {
  ClosedView,
  ExpiredView,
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
  const [chatOpen, setChatOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [extendOpen, setExtendOpen] = useState(false);
  const [extending, setExtending] = useState(false);
  const [reopening, setReopening] = useState(false);
  const seenMessagesRef = useRef(0);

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
    setChatOpen(false);
    setUnreadCount(0);
    setExtendOpen(false);
    setExtending(false);
    setReopening(false);
    seenMessagesRef.current = 0;
  }, [code]);

  const inviteStatus = preview?.inviteStatus ?? 'none';
  const effectiveToken = inviteStatus === 'valid' ? inviteToken : undefined;

  const autoJoin = Boolean(
    preview &&
      isAuthenticated &&
      (preview.status === 'active' ||
        (preview.status === 'expired' && preview.host.id === user?.id) ||
        (preview.persistent &&
          preview.status === 'finished' &&
          (preview.host.id === user?.id || hasJoinedFlag)) ||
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
    setHostPlay,
    extendRoom,
    reopenRoom,
    stopRoom,
    sendChatMessage,
    loadChatHistory,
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

  // If a join fails because the room moved on (started, finished, expired, cancelled),
  // refresh the preview so the page can switch to the matching view.
  useEffect(() => {
    if (
      joinState === 'error' &&
      joinError &&
      (joinError.code === 'ROOM_NOT_JOINABLE' ||
        joinError.code === 'ROOM_TIME_EXPIRED' ||
        joinError.code === 'ROOM_NOT_FOUND')
    ) {
      previewReload();
    }
  }, [joinState, joinError, previewReload]);

  // Track unread chat messages while the drawer is closed.
  useEffect(() => {
    if (chatOpen) {
      setUnreadCount(0);
      seenMessagesRef.current = state.messages.length;
      return;
    }
    if (state.messages.length > seenMessagesRef.current) {
      setUnreadCount((count) => count + (state.messages.length - seenMessagesRef.current));
      seenMessagesRef.current = state.messages.length;
    }
  }, [chatOpen, state.messages.length]);

  useEffect(() => {
    if (state.phase === 'closed') {
      setChatOpen(false);
      setExtendOpen(false);
    }
  }, [state.phase]);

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
  const rolePillRef = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!state.synced) {
      prevHostRef.current = null;
      return;
    }
    const prev = prevHostRef.current;
    if (prev && prev !== state.hostId) {
      if (state.hostId === state.you.id) {
        toast.info('You’re now the host of this room.');
        // Make the freshly unlocked host controls easy to spot.
        pop(rolePillRef.current, { scaleFrom: 1.16, duration: 540, ease: 'outBack' });
        pop(document.querySelector<HTMLElement>('.room__top-action--danger'), {
          scaleFrom: 1.12,
          duration: 540,
          delay: 90,
          ease: 'outBack',
        });
      } else if (prev === state.you.id) {
        toast.info('Host was transferred to another player.');
      } else {
        toast.info('The host has changed.');
      }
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
    if (state.persistent && connection === 'connected') {
      const result = await stopRoom();
      if (!result.ok) {
        await roomsApi.cancel(code);
      }
    } else {
      await roomsApi.cancel(code);
    }
    try {
      sessionStorage.removeItem(joinedFlagKey);
    } catch {
      // ignore
    }
    toast.success(state.persistent ? 'Room stopped.' : 'Room cancelled.');
    navigate('/');
  }, [code, connection, joinedFlagKey, navigate, state.persistent, stopRoom, toast]);

  const handleExtendTime = useCallback(
    async (addMinutes: number): Promise<string | null> => {
      setExtending(true);
      try {
        if (shouldConnect && connection === 'connected') {
          const result = await extendRoom(addMinutes);
          if (result.ok) {
            toast.success(`Added ${addMinutes} min to the room time limit.`);
            return null;
          }
          return result.error.message || 'Could not extend room time.';
        }
        const { extended } = await roomsApi.extend(code, addMinutes);
        dispatch({ type: 'ROOM_EXTENDED', payload: extended, receivedAt: Date.now() });
        previewReload();
        toast.success(`Added ${addMinutes} min to the room time limit.`);
        return null;
      } catch (error) {
        return describeError(error);
      } finally {
        setExtending(false);
      }
    },
    [code, connection, dispatch, extendRoom, previewReload, shouldConnect, toast],
  );

  const handleQuickExtend = useCallback(
    async (addMinutes: number) => {
      const errorMessage = await handleExtendTime(addMinutes);
      if (errorMessage) toast.error(errorMessage);
    },
    [handleExtendTime, toast],
  );

  const handleReopenRoom = useCallback(async () => {
    if (reopening) return;
    setReopening(true);
    try {
      if (shouldConnect && connection === 'connected') {
        const result = await reopenRoom();
        if (!result.ok) {
          toast.error(result.error.message || 'Could not reopen the room.');
          return;
        }
      } else {
        await roomsApi.reopen(code);
        previewReload();
      }
      toast.success('Room reopened — ready for the next round!');
    } catch (error) {
      toast.error(describeError(error));
    } finally {
      setReopening(false);
    }
  }, [code, connection, previewReload, reopenRoom, reopening, shouldConnect, toast]);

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
  const canUseChat =
    shouldConnect && state.synced && joinState === 'joined' && state.phase !== 'closed';
  const roomIsPersistent = state.synced ? state.persistent : Boolean(preview?.persistent);
  const roomExpiresAt = state.synced ? state.roomExpiresAt : (preview?.roomExpiresAt ?? null);
  const canExtend = state.synced
    ? state.canExtend
    : Boolean(preview?.host.id === user?.id && preview?.status !== 'cancelled' && (preview?.persistent || preview?.status !== 'finished'));
  const chatDisabled = state.phase === 'expired' || state.phase === 'closed';
  const roomTitle = preview?.quiz.title ?? (state.quizTitle || null);
  const showRole =
    shouldConnect && state.synced && joinState === 'joined' && state.phase !== 'closed';
  const role = state.you.isHost
    ? isParticipant
      ? {
          kind: 'host-playing',
          label: 'Host · playing',
          shortLabel: 'Host',
          icon: Gamepad2,
          title: 'You’re hosting and playing — you’ll answer on this screen like everyone else.',
        }
      : {
          kind: 'host-watching',
          label: 'Host · watching',
          shortLabel: 'Host',
          icon: Eye,
          title: 'You’re the host — you’ll watch the game live and never appear on the leaderboard.',
        }
    : {
        kind: 'player',
        label: 'Player',
        shortLabel: 'Player',
        icon: User,
        title: 'You’re playing — your answers count on the leaderboard.',
      };
  const RoleIcon = role.icon;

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
          persistent={state.persistent}
          reopening={reopening}
          onReopen={handleReopenRoom}
          onStopRoom={() => setConfirmCancel(true)}
        />
      );
    } else if (state.synced && state.phase === 'expired') {
      content = (
        <ExpiredView
          code={code}
          isHost={state.you.isHost}
          extending={extending}
          onExtend={(minutes) => void handleQuickExtend(minutes)}
          onOpenCustomExtend={() => setExtendOpen(true)}
          onStopRoom={() => setConfirmCancel(true)}
        />
      );
    } else if (state.synced && state.phase === 'closed') {
      content = <ClosedView reason={state.closed?.reason ?? 'cancelled'} />;
    } else if (preview.status === 'expired' && preview.host.id !== user?.id) {
      content = <ExpiredView code={code} isHost={false} />;
    } else if (preview.status === 'finished' && !autoJoin) {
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
            persistent={Boolean(preview.persistent)}
            reopening={reopening}
            onReopen={handleReopenRoom}
            onStopRoom={() => setConfirmCancel(true)}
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
              setHostPlay={setHostPlay}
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
              persistent={state.persistent}
              reopening={reopening}
              onReopen={handleReopenRoom}
              onStopRoom={() => setConfirmCancel(true)}
            />
          ) : (
            <RoomLoading label="Tallying final scores…" />
          );
          break;
        case 'expired':
          content = (
            <ExpiredView
              code={code}
              isHost={state.you.isHost}
              extending={extending}
              onExtend={(minutes) => void handleQuickExtend(minutes)}
              onOpenCustomExtend={() => setExtendOpen(true)}
              onStopRoom={() => setConfirmCancel(true)}
            />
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
            {showRole && (
              <span
                ref={rolePillRef}
                className={`room__role room__role--${role.kind}`}
                title={role.title}
              >
                <RoleIcon size={14} aria-hidden="true" />
                <span className="sr-only">{role.label}</span>
                <span className="room__role-label" aria-hidden="true">
                  {role.label}
                </span>
                <span className="room__role-short" aria-hidden="true">
                  {role.shortLabel}
                </span>
              </span>
            )}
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
            {roomIsPersistent && state.phase !== 'closed' && (
              <RoomTimeChip
                persistent={roomIsPersistent}
                roomExpiresAt={roomExpiresAt}
                clockOffsetMs={state.clockOffsetMs}
                canExtend={canExtend}
                onExtendClick={() => setExtendOpen(true)}
              />
            )}
            {canUseChat && (
              <button
                type="button"
                className="btn btn-ghost btn-sm room__chat-btn"
                onClick={() => setChatOpen((open) => !open)}
                aria-label="Toggle room chat"
                aria-expanded={chatOpen}
              >
                <MessageSquare size={15} aria-hidden="true" />
                <span className="room__action-long" aria-hidden="true">
                  Chat
                </span>
                {unreadCount > 0 && (
                  <span className="room__chat-badge" aria-label={`${unreadCount} unread messages`}>
                    {unreadCount > 99 ? '99+' : unreadCount}
                  </span>
                )}
              </button>
            )}
            {shouldConnect &&
              state.synced &&
              joinState === 'joined' &&
              state.phase !== 'closed' && (
                <span
                  className={`conn-pill conn-pill--${
                    connection !== 'connected' || state.phase === 'expired'
                      ? 'retry'
                      : state.phase === 'finished'
                        ? 'done'
                        : 'live'
                  }`}
                  role="status"
                >
                  <span className="conn-pill__dot" aria-hidden="true" />
                  {connection !== 'connected'
                    ? 'Reconnecting…'
                    : state.phase === 'expired'
                      ? 'Time up'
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
                  aria-label="Cancel room"
                >
                  <Trash2 size={15} aria-hidden="true" />
                  <span className="room__action-long" aria-hidden="true">
                    Cancel room
                  </span>
                  <span className="room__action-short" aria-hidden="true">
                    Cancel
                  </span>
                </button>
              ) : isParticipant ? (
                <button
                  type="button"
                  className="btn btn-ghost btn-sm room__top-action"
                  onClick={() => setConfirmLeave(true)}
                  aria-label="Leave game"
                >
                  <LogOut size={15} aria-hidden="true" />
                  <span className="room__action-long" aria-hidden="true">
                    Leave game
                  </span>
                  <span className="room__action-short" aria-hidden="true">
                    Leave
                  </span>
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

      {canUseChat && (
        <RoomChatPanel
          open={chatOpen}
          onClose={() => setChatOpen(false)}
          messages={state.messages}
          loaded={state.chatLoaded}
          hasMore={state.chatHasMore}
          nextCursor={state.chatNextCursor}
          youId={state.you.id || user?.id || ''}
          disabled={chatDisabled || connection !== 'connected'}
          disabledReason={
            state.phase === 'expired'
              ? 'Room time limit reached — chat resumes when the host adds time.'
              : connection !== 'connected'
                ? 'Reconnecting to chat…'
                : undefined
          }
          dispatch={dispatch}
          sendMessage={sendChatMessage}
          loadHistory={loadChatHistory}
        />
      )}

      <ExtendRoomModal
        open={extendOpen}
        expired={state.phase === 'expired' || preview?.status === 'expired'}
        onClose={() => setExtendOpen(false)}
        onExtend={handleExtendTime}
      />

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
