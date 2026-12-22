import {
  useCallback,
  useEffect,
  useReducer,
  useRef,
  useState,
  type Dispatch,
} from 'react';
import { io, type Socket } from 'socket.io-client';
import { useAuth } from '../../context/AuthContext';
import { API_BASE_URL } from '../../lib/config';
import { ApiError } from '../../lib/errors';
import { refreshAccessToken } from '../../lib/refresh';
import { emitAck } from '../../lib/socketAck';
import type { ChatHistoryResponse, ValidationDetail } from '../../types/api';
import type {
  AckResponse,
  AnswerCountEvent,
  AnswerSubmitData,
  ChatSendData,
  GameFinishedEvent,
  GameStartData,
  GameStartedEvent,
  HostChangedEvent,
  HostPlayData,
  QuestionEndEvent,
  QuestionStartEvent,
  RoomClosedEvent,
  RoomExtendedEvent,
  RoomJoinData,
  RoomJoinPayload,
  RoomLeaveData,
  RoomReopenedEvent,
  RoomStateEvent,
  RoomStopData,
  RoomTimeExpiredEvent,
  RoomUpdatedEvent,
} from '../../types/socket';
import {
  createInitialRoomState,
  roomReducer,
  type RoomAction,
  type RoomGameState,
} from './roomReducer';

export type ConnectionState = 'idle' | 'connecting' | 'connected' | 'reconnecting' | 'offline';
export type JoinState = 'idle' | 'joining' | 'joined' | 'error';

export interface UseRoomSocketOptions {
  code: string;
  /** Invite token (`t` query param) to present on room:join, when valid. */
  inviteToken?: string;
  /** Start connecting and joining as soon as true (and an access token exists). */
  active: boolean;
}

export interface UseRoomSocketResult {
  state: RoomGameState;
  dispatch: Dispatch<RoomAction>;
  joinState: JoinState;
  joinError: ApiError | null;
  joinInfo: RoomJoinData | null;
  connection: ConnectionState;
  /** Timestamp of the last automatic rejoin, for "Reconnected" feedback. */
  rejoinedAt: number | null;
  /** Retry a failed join (or manual reconnect). */
  retry: () => void;
  leave: () => Promise<RoomLeaveData | null>;
  startGame: () => Promise<AckResponse<GameStartData>>;
  submitAnswer: (questionId: string, selectedIndex: number) => Promise<AckResponse<AnswerSubmitData>>;
  setHostPlay: (playing: boolean) => Promise<AckResponse<HostPlayData>>;
  extendRoom: (addMinutes: number) => Promise<AckResponse<RoomExtendedEvent>>;
  reopenRoom: (quizId?: string) => Promise<AckResponse<RoomReopenedEvent>>;
  stopRoom: () => Promise<AckResponse<RoomStopData>>;
  sendChatMessage: (text: string) => Promise<AckResponse<ChatSendData>>;
  loadChatHistory: (options?: {
    limit?: number;
    before?: string;
  }) => Promise<AckResponse<ChatHistoryResponse>>;
}

function ackFailure(error: {
  code: string;
  message: string;
  details?: ValidationDetail[];
}): ApiError {
  return new ApiError(0, error.code, error.message, { details: error.details });
}

/**
 * Owns the Socket.io connection for one room:
 * - authenticates with `handshake.auth.token`
 * - joins with `room:join` and joins again automatically after every reconnect
 * - feeds every server event into the pure room reducer
 * - refreshes the access token and retries when the handshake is rejected
 */
export function useRoomSocket({
  code,
  inviteToken,
  active,
}: UseRoomSocketOptions): UseRoomSocketResult {
  const { session } = useAuth();
  const accessToken = session?.accessToken ?? null;
  const hasToken = Boolean(accessToken);

  const [state, dispatch] = useReducer(roomReducer, code, createInitialRoomState);
  const [joinState, setJoinState] = useState<JoinState>('idle');
  const [joinError, setJoinError] = useState<ApiError | null>(null);
  const [joinInfo, setJoinInfo] = useState<RoomJoinData | null>(null);
  const [connection, setConnection] = useState<ConnectionState>('idle');
  const [rejoinedAt, setRejoinedAt] = useState<number | null>(null);
  const [attempt, setAttempt] = useState(0);

  const socketRef = useRef<Socket | null>(null);
  const tokenRef = useRef<string | null>(accessToken);
  const codeRef = useRef(code);
  const inviteTokenRef = useRef(inviteToken);
  const joinedRef = useRef(false);
  const disposedRef = useRef(false);
  const authRetryRef = useRef(false);
  const timersRef = useRef<number[]>([]);

  // Latest values for event callbacks (which outlive a single render).
  tokenRef.current = accessToken;
  codeRef.current = code;
  inviteTokenRef.current = inviteToken;

  // Keep the handshake token fresh when the session rotates the access token.
  useEffect(() => {
    const socket = socketRef.current;
    if (socket && accessToken) socket.auth = { token: accessToken };
  }, [accessToken]);

  useEffect(() => {
    if (!active || !hasToken) return;

    disposedRef.current = false;
    joinedRef.current = false;
    setJoinInfo(null);
    setJoinError(null);
    setRejoinedAt(null);
    setJoinState('joining');
    setConnection('connecting');
    dispatch({ type: 'RESET' });

    const timers = timersRef.current;
    const later = (fn: () => void, ms: number) => {
      const id = window.setTimeout(fn, ms);
      timers.push(id);
    };

    const socket = io(API_BASE_URL, {
      auth: { token: tokenRef.current ?? '' },
      transports: ['websocket'],
      autoConnect: false,
      forceNew: true,
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 700,
      reconnectionDelayMax: 4000,
      randomizationFactor: 0.4,
    });
    socketRef.current = socket;

    const attemptJoin = async (
      mode: 'initial' | 'reconnect',
      retryCount = 0,
    ): Promise<void> => {
      if (disposedRef.current || socketRef.current !== socket || !socket.connected) return;

      const payload: RoomJoinPayload = { code: codeRef.current };
      if (inviteTokenRef.current) payload.token = inviteTokenRef.current;

      const result = await emitAck<RoomJoinData>(socket, 'room:join', payload, 8000);
      if (disposedRef.current || socketRef.current !== socket) return;

      if (result.ok) {
        joinedRef.current = true;
        setJoinInfo(result.data);
        setJoinState('joined');
        setJoinError(null);
        if (mode === 'reconnect') setRejoinedAt(Date.now());
        return;
      }

      const { code: errorCode } = result.error;
      const retryable =
        errorCode === 'RATE_LIMITED' || errorCode === 'TIMEOUT' || errorCode === 'NETWORK_ERROR';
      if (retryable && retryCount < 3) {
        later(() => void attemptJoin(mode, retryCount + 1), 2300 + retryCount * 1000);
        return;
      }

      joinedRef.current = false;
      setJoinError(ackFailure(result.error));
      setJoinState('error');
      setConnection('offline');
      socket.disconnect();
    };

    socket.on('connect', () => {
      if (disposedRef.current) return;
      setConnection('connected');
      void attemptJoin(joinedRef.current ? 'reconnect' : 'initial');
    });

    socket.on('disconnect', (reason: string) => {
      if (disposedRef.current) return;
      if (reason === 'io client disconnect') {
        setConnection('offline');
        return;
      }
      if (socket.active) {
        // Socket.io is retrying the transport automatically.
        setConnection('reconnecting');
        return;
      }
      setConnection('offline');
      if (reason === 'io server disconnect') {
        // The server closed the namespace (e.g. shutdown); try again shortly.
        later(() => {
          if (!disposedRef.current) socket.connect();
        }, 2000);
      }
    });

    socket.on('connect_error', (error: Error & { data?: { code?: string } }) => {
      if (disposedRef.current) return;
      const authCode = error.data?.code;
      if (authCode === 'AUTH_EXPIRED' || authCode === 'AUTH_INVALID' || authCode === 'AUTH_MISSING') {
        // Namespace middleware rejected us and socket.io closed the manager;
        // rotate the access token, then explicitly reopen the connection.
        if (authRetryRef.current) return;
        authRetryRef.current = true;
        refreshAccessToken()
          .then((newToken) => {
            if (disposedRef.current || !newToken) return;
            socket.auth = { token: newToken };
            if (!socket.active) socket.connect();
          })
          .catch(() => {
            if (disposedRef.current) return;
            later(() => {
              if (disposedRef.current || !socketRef.current) return;
              if (tokenRef.current) socket.auth = { token: tokenRef.current };
              if (!socket.active) socket.connect();
            }, 3500);
          })
          .finally(() => {
            authRetryRef.current = false;
          });
        return;
      }

      setConnection(joinedRef.current ? 'reconnecting' : 'connecting');
      if (!socket.active) {
        later(() => {
          if (!disposedRef.current) socket.connect();
        }, 2000);
      }
    });

    socket.on('room:state', (payload: RoomStateEvent) => {
      dispatch({ type: 'ROOM_STATE', payload, receivedAt: Date.now() });
    });
    socket.on('room:updated', (payload: RoomUpdatedEvent) => {
      dispatch({ type: 'ROOM_UPDATED', payload, receivedAt: Date.now() });
    });
    socket.on('host:changed', (payload: HostChangedEvent) => {
      dispatch({ type: 'HOST_CHANGED', payload });
    });
    socket.on('game:started', (payload: GameStartedEvent) => {
      dispatch({ type: 'GAME_STARTED', payload, receivedAt: Date.now() });
    });
    socket.on('question:start', (payload: QuestionStartEvent) => {
      dispatch({ type: 'QUESTION_START', payload, receivedAt: Date.now() });
    });
    socket.on('answer:count', (payload: AnswerCountEvent) => {
      dispatch({ type: 'ANSWER_COUNT', payload });
    });
    socket.on('question:end', (payload: QuestionEndEvent) => {
      dispatch({ type: 'QUESTION_END', payload, receivedAt: Date.now() });
    });
    socket.on('game:finished', (payload: GameFinishedEvent) => {
      dispatch({ type: 'GAME_FINISHED', payload, receivedAt: Date.now() });
    });
    socket.on('room:time_expired', (payload: RoomTimeExpiredEvent) => {
      dispatch({ type: 'ROOM_TIME_EXPIRED', payload, receivedAt: Date.now() });
    });
    socket.on('room:extended', (payload: RoomExtendedEvent) => {
      dispatch({ type: 'ROOM_EXTENDED', payload, receivedAt: Date.now() });
    });
    socket.on('room:reopened', (payload: RoomReopenedEvent) => {
      dispatch({ type: 'ROOM_REOPENED', payload, receivedAt: Date.now() });
    });
    socket.on('chat:message', (payload: import('../../types/api').ChatMessage) => {
      dispatch({ type: 'CHAT_MESSAGE', payload });
    });
    socket.on('room:closed', (payload: RoomClosedEvent) => {
      dispatch({ type: 'ROOM_CLOSED', payload });
    });

    socket.connect();

    return () => {
      disposedRef.current = true;
      for (const id of timers) window.clearTimeout(id);
      timers.length = 0;
      socket.removeAllListeners();
      socket.disconnect();
      if (socketRef.current === socket) socketRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, attempt, hasToken, code]);

  const retry = useCallback(() => {
    setAttempt((value) => value + 1);
  }, []);

  const leave = useCallback(async (): Promise<RoomLeaveData | null> => {
    const socket = socketRef.current;
    joinedRef.current = false;
    if (!socket) return null;
    let data: RoomLeaveData | null = null;
    if (socket.connected) {
      const result = await emitAck<RoomLeaveData>(socket, 'room:leave', {}, 4000);
      if (result.ok) data = result.data;
    }
    socket.disconnect();
    return data;
  }, []);

  const startGame = useCallback(async (): Promise<AckResponse<GameStartData>> => {
    const socket = socketRef.current;
    if (!socket) {
      return { ok: false, error: { code: 'OFFLINE', message: 'You are not connected to the room.' } };
    }
    return emitAck<GameStartData>(socket, 'game:start', {}, 8000);
  }, []);

  const submitAnswer = useCallback(
    async (questionId: string, selectedIndex: number): Promise<AckResponse<AnswerSubmitData>> => {
      const socket = socketRef.current;
      if (!socket) {
        return {
          ok: false,
          error: { code: 'OFFLINE', message: 'You are not connected to the room.' },
        };
      }
      // Strict payload: only questionId and selectedIndex — never timestamps.
      return emitAck<AnswerSubmitData>(socket, 'answer:submit', { questionId, selectedIndex }, 8000);
    },
    [],
  );

  const setHostPlay = useCallback(async (playing: boolean): Promise<AckResponse<HostPlayData>> => {
    const socket = socketRef.current;
    if (!socket) {
      return {
        ok: false,
        error: { code: 'OFFLINE', message: 'You are not connected to the room.' },
      };
    }
    return emitAck<HostPlayData>(socket, 'host:play', { playing }, 8000);
  }, []);

  const extendRoom = useCallback(
    async (addMinutes: number): Promise<AckResponse<RoomExtendedEvent>> => {
      const socket = socketRef.current;
      if (!socket) {
        return {
          ok: false,
          error: { code: 'OFFLINE', message: 'You are not connected to the room.' },
        };
      }
      return emitAck<RoomExtendedEvent>(socket, 'room:extend', { addMinutes }, 8000);
    },
    [],
  );

  const reopenRoom = useCallback(
    async (quizId?: string): Promise<AckResponse<RoomReopenedEvent>> => {
      const socket = socketRef.current;
      if (!socket) {
        return {
          ok: false,
          error: { code: 'OFFLINE', message: 'You are not connected to the room.' },
        };
      }
      return emitAck<RoomReopenedEvent>(socket, 'room:reopen', quizId ? { quizId } : {}, 8000);
    },
    [],
  );

  const stopRoom = useCallback(async (): Promise<AckResponse<RoomStopData>> => {
    const socket = socketRef.current;
    if (!socket) {
      return {
        ok: false,
        error: { code: 'OFFLINE', message: 'You are not connected to the room.' },
      };
    }
    return emitAck<RoomStopData>(socket, 'room:stop', {}, 8000);
  }, []);

  const sendChatMessage = useCallback(
    async (text: string): Promise<AckResponse<ChatSendData>> => {
      const socket = socketRef.current;
      if (!socket) {
        return {
          ok: false,
          error: { code: 'OFFLINE', message: 'You are not connected to the room.' },
        };
      }
      return emitAck<ChatSendData>(socket, 'chat:send', { text }, 8000);
    },
    [],
  );

  const loadChatHistory = useCallback(
    async (
      options: { limit?: number; before?: string } = {},
    ): Promise<AckResponse<ChatHistoryResponse>> => {
      const socket = socketRef.current;
      if (!socket) {
        return {
          ok: false,
          error: { code: 'OFFLINE', message: 'You are not connected to the room.' },
        };
      }
      return emitAck<ChatHistoryResponse>(socket, 'chat:history', options, 8000);
    },
    [],
  );

  return {
    state,
    dispatch,
    joinState,
    joinError,
    joinInfo,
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
  };
}
