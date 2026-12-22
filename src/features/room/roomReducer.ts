import type { ChatMessage, LeaderboardEntry } from '../../types/api';
import type {
  AnswerCountEvent,
  GameFinishedEvent,
  GameStartedEvent,
  HostChangedEvent,
  PlayerState,
  QuestionEndEvent,
  QuestionStartEvent,
  RoomClosedEvent,
  RoomExtendedEvent,
  RoomPhase,
  RoomReopenedEvent,
  RoomSettingsState,
  RoomStateEvent,
  RoomTimeExpiredEvent,
  RoomUpdatedEvent,
  SelfState,
} from '../../types/socket';

export interface OpenQuestion {
  id: string;
  index: number;
  total: number;
  text: string;
  options: string[];
  timeLimitSec: number;
  points: number;
  /** Server-clock epoch ms. */
  startedAtMs: number;
  /** Server-clock epoch ms. */
  endsAtMs: number;
}

export interface InterludeState {
  /** Index of the question that just ended, or -1 while waiting for the first question. */
  index: number;
  total: number;
  /** Estimated server-clock epoch ms of the next event (question:start / game:finished). */
  endsAtMs: number | null;
  isFinal: boolean;
}

export interface FinishedSummary {
  code: string;
  quizTitle: string;
  finishedAt: string;
  totalQuestions: number | null;
  leaderboard: LeaderboardEntry[];
  winners: LeaderboardEntry[];
}

export interface RoomGameState {
  /** True once the first room:state snapshot arrived. */
  synced: boolean;
  phase: RoomPhase;
  status: 'lobby' | 'active' | 'finished' | 'cancelled' | 'expired';
  code: string;
  quizTitle: string;
  hostId: string;
  persistent: boolean;
  roomExpiresAt: string | null;
  roomExpiredAt: string | null;
  canExtend: boolean;
  expiredFromStatus: 'lobby' | 'active' | 'finished' | null;
  settings: RoomSettingsState;
  players: PlayerState[];
  leaderboard: LeaderboardEntry[];
  you: SelfState;
  totalQuestions: number | null;
  startedAt: string | null;
  finishedAt: string | null;
  /** Estimate of (server clock - client clock) in ms, refreshed from every event. */
  clockOffsetMs: number;
  question: OpenQuestion | null;
  answered: boolean;
  selectedIndex: number | null;
  answerCount: AnswerCountEvent | null;
  lastResult: QuestionEndEvent | null;
  /** Options of the question just revealed, kept for the result cards. */
  lastOptions: string[] | null;
  interlude: InterludeState | null;
  finished: FinishedSummary | null;
  closed: RoomClosedEvent | null;
  messages: ChatMessage[];
  chatLoaded: boolean;
  chatHasMore: boolean;
  chatNextCursor: string | null;
}

export type RoomAction =
  | { type: 'RESET' }
  | { type: 'ROOM_STATE'; payload: RoomStateEvent; receivedAt: number }
  | { type: 'ROOM_UPDATED'; payload: RoomUpdatedEvent; receivedAt: number }
  | { type: 'HOST_CHANGED'; payload: HostChangedEvent }
  | { type: 'GAME_STARTED'; payload: GameStartedEvent; receivedAt: number }
  | { type: 'QUESTION_START'; payload: QuestionStartEvent; receivedAt: number }
  | { type: 'ANSWER_COUNT'; payload: AnswerCountEvent }
  | { type: 'QUESTION_END'; payload: QuestionEndEvent; receivedAt: number }
  | { type: 'GAME_FINISHED'; payload: GameFinishedEvent; receivedAt: number }
  | { type: 'ROOM_TIME_EXPIRED'; payload: RoomTimeExpiredEvent; receivedAt: number }
  | { type: 'ROOM_EXTENDED'; payload: RoomExtendedEvent; receivedAt: number }
  | { type: 'ROOM_REOPENED'; payload: RoomReopenedEvent; receivedAt: number }
  | { type: 'ROOM_CLOSED'; payload: RoomClosedEvent }
  | { type: 'CHAT_MESSAGE'; payload: ChatMessage }
  | {
      type: 'CHAT_HISTORY_LOADED';
      items: ChatMessage[];
      hasMore: boolean;
      nextCursor: string | null;
      prepend: boolean;
    }
  | { type: 'ANSWER_ACCEPTED'; questionId: string; selectedIndex: number }
  | { type: 'ANSWER_ALREADY_RECORDED'; questionId: string; selectedIndex?: number | null };

export function createInitialRoomState(code = ''): RoomGameState {
  return {
    synced: false,
    phase: 'lobby',
    status: 'lobby',
    code,
    quizTitle: '',
    hostId: '',
    persistent: false,
    roomExpiresAt: null,
    roomExpiredAt: null,
    canExtend: false,
    expiredFromStatus: null,
    settings: { maxPlayers: 0, interludeSec: 0 },
    players: [],
    leaderboard: [],
    you: { id: '', username: null, score: 0, isHost: false, answeredCurrent: false },
    totalQuestions: null,
    startedAt: null,
    finishedAt: null,
    clockOffsetMs: 0,
    question: null,
    answered: false,
    selectedIndex: null,
    answerCount: null,
    lastResult: null,
    lastOptions: null,
    interlude: null,
    finished: null,
    closed: null,
    messages: [],
    chatLoaded: false,
    chatHasMore: false,
    chatNextCursor: null,
  };
}

function mergeMessages(
  existing: ChatMessage[],
  incoming: ChatMessage[],
  mode: 'append' | 'prepend',
): ChatMessage[] {
  const combined = mode === 'prepend' ? [...incoming, ...existing] : [...existing, ...incoming];
  const seen = new Set<string>();
  const result: ChatMessage[] = [];
  for (const message of combined) {
    if (seen.has(message.id)) continue;
    seen.add(message.id);
    result.push(message);
  }
  return result;
}

/** Score descending, then earlier join first — mirrors the backend serializer. */
export function leaderboardFromPlayers(players: PlayerState[]): LeaderboardEntry[] {
  return [...players]
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return Date.parse(a.joinedAt) - Date.parse(b.joinedAt);
    })
    .map((player, index) => ({
      rank: index + 1,
      userId: player.userId,
      username: player.username,
      score: player.score,
      connected: player.connected,
    }));
}

/** Tied top scorers only count when somebody scored above zero. */
export function winnersFromLeaderboard(leaderboard: LeaderboardEntry[]): LeaderboardEntry[] {
  const topScore = leaderboard[0]?.score ?? 0;
  if (topScore <= 0) return [];
  return leaderboard.filter((entry) => entry.score === topScore);
}

function mergeScores(players: PlayerState[], leaderboard: LeaderboardEntry[]): PlayerState[] {
  const byId = new Map(leaderboard.map((entry) => [entry.userId, entry]));
  return players.map((player) => {
    const entry = byId.get(player.userId);
    return entry
      ? { ...player, score: entry.score, username: entry.username, connected: entry.connected }
      : player;
  });
}

function applyRoomState(
  prev: RoomGameState,
  payload: RoomStateEvent,
  receivedAt: number,
): RoomGameState {
  const clockOffsetMs = Date.parse(payload.serverNow) - receivedAt;
  const persistent = Boolean(payload.persistent ?? prev.persistent);
  const base: RoomGameState = {
    ...prev,
    synced: true,
    code: payload.code,
    quizTitle: payload.quizTitle,
    hostId: payload.hostId,
    persistent,
    roomExpiresAt: payload.roomExpiresAt ?? null,
    roomExpiredAt: payload.roomExpiredAt ?? null,
    canExtend:
      payload.canExtend ??
      Boolean(payload.you.isHost && payload.status !== 'cancelled' && (persistent || payload.status !== 'finished')),
    expiredFromStatus: payload.status === 'expired' ? prev.expiredFromStatus : null,
    settings: payload.settings,
    players: payload.players,
    leaderboard: payload.leaderboard ?? leaderboardFromPlayers(payload.players),
    you: payload.you,
    startedAt: payload.startedAt,
    finishedAt: payload.finishedAt,
    clockOffsetMs,
    closed: null,
  };

  if (payload.status === 'lobby') {
    return {
      ...base,
      phase: 'lobby',
      status: 'lobby',
      totalQuestions: null,
      question: null,
      answered: false,
      selectedIndex: null,
      answerCount: null,
      lastResult: null,
      lastOptions: null,
      interlude: null,
      finished: null,
    };
  }

  if (payload.status === 'active') {
    const current = payload.currentQuestion;
    const total = current?.total ?? prev.totalQuestions ?? null;

    if (current && !current.closed) {
      const sameQuestion = prev.question?.id === current.id;
      return {
        ...base,
        phase: 'question',
        status: 'active',
        totalQuestions: total,
        question: {
          id: current.id,
          index: current.index,
          total: current.total,
          text: current.text,
          options: current.options,
          timeLimitSec: current.timeLimitSec,
          points: current.points,
          startedAtMs: Date.parse(current.startedAt),
          endsAtMs: Date.parse(current.endsAt),
        },
        answered: current.answered || payload.you.answeredCurrent,
        selectedIndex: sameQuestion ? prev.selectedIndex : null,
        answerCount: sameQuestion ? prev.answerCount : null,
        lastResult: null,
        lastOptions: null,
        interlude: null,
        finished: null,
      };
    }

    if (current && current.closed) {
      // Reconnected between questions (or after the last one, before game:finished).
      return {
        ...base,
        phase: 'interlude',
        status: 'active',
        totalQuestions: total,
        question: null,
        answered: false,
        selectedIndex: null,
        answerCount: null,
        lastResult: prev.lastResult?.index === current.index ? prev.lastResult : null,
        lastOptions: current.options,
        interlude:
          prev.interlude?.index === current.index
            ? prev.interlude
            : {
                index: current.index,
                total: current.total,
                endsAtMs: null,
                isFinal: current.index + 1 >= current.total,
              },
        finished: null,
      };
    }

    // Active, but the first question has not been emitted yet.
    return {
      ...base,
      phase: 'interlude',
      status: 'active',
      totalQuestions: total,
      question: null,
      answered: false,
      selectedIndex: null,
      answerCount: null,
      lastResult: null,
      lastOptions: null,
      interlude: { index: -1, total: total ?? 0, endsAtMs: null, isFinal: false },
      finished: null,
    };
  }

  if (payload.status === 'finished') {
    const leaderboard = payload.leaderboard ?? leaderboardFromPlayers(payload.players);
    return {
      ...base,
      phase: 'finished',
      status: 'finished',
      totalQuestions: prev.totalQuestions,
      question: null,
      answered: false,
      selectedIndex: null,
      answerCount: null,
      lastResult: null,
      lastOptions: null,
      interlude: null,
      finished: {
        code: payload.code,
        quizTitle: payload.quizTitle,
        finishedAt: payload.finishedAt ?? new Date().toISOString(),
        totalQuestions: prev.totalQuestions,
        leaderboard,
        winners: winnersFromLeaderboard(leaderboard),
      },
    };
  }

  if (payload.status === 'expired') {
    return {
      ...base,
      phase: 'expired',
      status: 'expired',
      question: null,
      answered: false,
      selectedIndex: null,
      answerCount: null,
      lastResult: null,
      lastOptions: null,
      interlude: null,
    };
  }

  return {
    ...base,
    phase: 'closed',
    status: 'cancelled',
    question: null,
    answered: false,
    selectedIndex: null,
    answerCount: null,
    lastResult: null,
    lastOptions: null,
    interlude: null,
    finished: null,
    closed: { code: payload.code, reason: 'cancelled' },
  };
}

export function roomReducer(state: RoomGameState, action: RoomAction): RoomGameState {
  switch (action.type) {
    case 'RESET':
      return createInitialRoomState(state.code);

    case 'ROOM_STATE':
      return applyRoomState(state, action.payload, action.receivedAt);

    case 'ROOM_UPDATED': {
      const { payload } = action;
      const players = payload.players;
      const leaderboard = leaderboardFromPlayers(players);
      const selfEntry = players.find((player) => player.userId === state.you.id);
      const isHost = payload.hostId === state.you.id;
      const persistent = payload.persistent ?? state.persistent;
      const nextPhase: RoomPhase =
        payload.status === 'expired'
          ? 'expired'
          : state.phase === 'expired' && payload.status === 'finished'
            ? 'finished'
            : state.phase === 'expired' && payload.status === 'lobby'
              ? 'lobby'
              : state.phase;
      return {
        ...state,
        phase: nextPhase,
        status: payload.status,
        quizTitle: payload.quizTitle,
        hostId: payload.hostId,
        persistent,
        roomExpiresAt:
          payload.roomExpiresAt !== undefined ? payload.roomExpiresAt : state.roomExpiresAt,
        roomExpiredAt:
          payload.roomExpiredAt !== undefined ? payload.roomExpiredAt : state.roomExpiredAt,
        canExtend: Boolean(
          isHost && payload.status !== 'cancelled' && (persistent || payload.status !== 'finished'),
        ),
        settings: payload.settings,
        players,
        leaderboard,
        you: {
          ...state.you,
          username: selfEntry?.username ?? state.you.username,
          score: selfEntry?.score ?? (isHost && !selfEntry ? 0 : state.you.score),
          isHost,
          isPlaying: Boolean(selfEntry),
        },
        startedAt: payload.startedAt,
        finishedAt: payload.finishedAt,
        clockOffsetMs: Date.parse(payload.serverNow) - action.receivedAt,
      };
    }

    case 'HOST_CHANGED': {
      const { payload } = action;
      return {
        ...state,
        hostId: payload.hostId,
        you: { ...state.you, isHost: payload.hostId === state.you.id },
      };
    }

    case 'GAME_STARTED': {
      const { payload } = action;
      return {
        ...state,
        phase: 'interlude',
        status: 'active',
        quizTitle: payload.quizTitle,
        totalQuestions: payload.totalQuestions,
        startedAt: payload.startedAt,
        finishedAt: null,
        clockOffsetMs: Date.parse(payload.serverNow) - action.receivedAt,
        question: null,
        answered: false,
        selectedIndex: null,
        answerCount: null,
        lastResult: null,
        lastOptions: null,
        interlude: { index: -1, total: payload.totalQuestions, endsAtMs: null, isFinal: false },
        finished: null,
        closed: null,
        you: { ...state.you, answeredCurrent: false },
      };
    }

    case 'QUESTION_START': {
      const { payload } = action;
      return {
        ...state,
        phase: 'question',
        status: 'active',
        quizTitle: state.quizTitle,
        totalQuestions: payload.total,
        clockOffsetMs: Date.parse(payload.serverNow) - action.receivedAt,
        question: {
          id: payload.question.id,
          index: payload.index,
          total: payload.total,
          text: payload.question.text,
          options: payload.question.options,
          timeLimitSec: payload.question.timeLimitSec,
          points: payload.question.points,
          startedAtMs: Date.parse(payload.startedAt),
          endsAtMs: Date.parse(payload.endsAt),
        },
        answered: false,
        selectedIndex: null,
        answerCount: null,
        lastResult: null,
        lastOptions: null,
        interlude: null,
        finished: null,
        you: { ...state.you, answeredCurrent: false },
      };
    }

    case 'ANSWER_COUNT': {
      if (!state.question || state.question.id !== action.payload.questionId) return state;
      return { ...state, answerCount: action.payload };
    }

    case 'QUESTION_END': {
      const { payload } = action;
      const serverNowMs = Date.parse(payload.serverNow);
      const interludeMs = Math.max(0, state.settings.interludeSec) * 1000;
      const players = state.players.map((player) => {
        const result = payload.players.find((entry) => entry.userId === player.userId);
        return result ? { ...player, score: result.score } : player;
      });
      const selfEntry = payload.players.find((entry) => entry.userId === state.you.id);
      return {
        ...state,
        phase: 'interlude',
        status: 'active',
        clockOffsetMs: serverNowMs - action.receivedAt,
        question: null,
        answered: false,
        selectedIndex: null,
        answerCount: null,
        lastResult: payload,
        lastOptions: state.question?.index === payload.index ? state.question.options : null,
        interlude: {
          index: payload.index,
          total: payload.total,
          endsAtMs: serverNowMs + interludeMs,
          isFinal: payload.index + 1 >= payload.total,
        },
        leaderboard: payload.leaderboard,
        players,
        you: {
          ...state.you,
          score: selfEntry?.score ?? state.you.score,
          answeredCurrent: false,
        },
      };
    }

    case 'GAME_FINISHED': {
      const { payload } = action;
      return {
        ...state,
        phase: 'finished',
        status: 'finished',
        clockOffsetMs: Date.parse(payload.serverNow) - action.receivedAt,
        finishedAt: payload.finishedAt,
        totalQuestions: payload.totalQuestions,
        question: null,
        answered: false,
        selectedIndex: null,
        answerCount: null,
        lastResult: null,
        lastOptions: null,
        interlude: null,
        leaderboard: payload.leaderboard,
        players: mergeScores(state.players, payload.leaderboard),
        finished: {
          code: payload.code,
          quizTitle: payload.quizTitle,
          finishedAt: payload.finishedAt,
          totalQuestions: payload.totalQuestions,
          leaderboard: payload.leaderboard,
          winners: payload.winners,
        },
        you: {
          ...state.you,
          score:
            payload.leaderboard.find((entry) => entry.userId === state.you.id)?.score ??
            state.you.score,
          answeredCurrent: false,
        },
      };
    }

    case 'ROOM_TIME_EXPIRED': {
      const { payload } = action;
      return {
        ...state,
        phase: 'expired',
        status: 'expired',
        roomExpiresAt: payload.roomExpiresAt,
        roomExpiredAt: payload.expiredAt,
        expiredFromStatus: payload.previousStatus,
        canExtend: state.you.isHost,
        clockOffsetMs: Date.parse(payload.serverNow) - action.receivedAt,
        question: null,
        answered: false,
        selectedIndex: null,
        answerCount: null,
        lastResult: null,
        lastOptions: null,
        interlude: null,
      };
    }

    case 'ROOM_EXTENDED': {
      const { payload } = action;
      const resetRound = payload.restoredFromExpiry && payload.previousStatus === 'active';
      const players = resetRound
        ? state.players.map((player) => ({ ...player, score: 0 }))
        : state.players;
      return {
        ...state,
        persistent: true,
        status: payload.status,
        phase: payload.restoredFromExpiry
          ? payload.status === 'finished'
            ? 'finished'
            : 'lobby'
          : state.phase,
        roomExpiresAt: payload.roomExpiresAt,
        roomExpiredAt: null,
        expiredFromStatus: null,
        canExtend: state.you.isHost,
        clockOffsetMs: Date.parse(payload.serverNow) - action.receivedAt,
        ...(resetRound
          ? {
              players,
              leaderboard: leaderboardFromPlayers(players),
              totalQuestions: null,
              startedAt: null,
              finishedAt: null,
              question: null,
              answered: false,
              selectedIndex: null,
              answerCount: null,
              lastResult: null,
              lastOptions: null,
              interlude: null,
              finished: null,
              you: { ...state.you, score: 0, answeredCurrent: false },
            }
          : {}),
      };
    }

    case 'ROOM_REOPENED': {
      const { payload } = action;
      const players = state.players.map((player) => ({ ...player, score: 0 }));
      return {
        ...state,
        phase: 'lobby',
        status: 'lobby',
        quizTitle: payload.quizTitle,
        players,
        leaderboard: leaderboardFromPlayers(players),
        totalQuestions: null,
        startedAt: null,
        finishedAt: null,
        question: null,
        answered: false,
        selectedIndex: null,
        answerCount: null,
        lastResult: null,
        lastOptions: null,
        interlude: null,
        finished: null,
        clockOffsetMs: Date.parse(payload.serverNow) - action.receivedAt,
        you: { ...state.you, score: 0, answeredCurrent: false },
      };
    }

    case 'ROOM_CLOSED':
      return {
        ...state,
        phase: 'closed',
        status: 'cancelled',
        closed: action.payload,
        question: null,
        answered: false,
        selectedIndex: null,
        answerCount: null,
        lastResult: null,
        lastOptions: null,
        interlude: null,
      };

    case 'CHAT_MESSAGE':
      return {
        ...state,
        messages: mergeMessages(state.messages, [action.payload], 'append'),
      };

    case 'CHAT_HISTORY_LOADED':
      return {
        ...state,
        messages: mergeMessages(
          state.messages,
          action.items,
          action.prepend ? 'prepend' : 'append',
        ),
        chatLoaded: true,
        chatHasMore: action.hasMore,
        chatNextCursor: action.nextCursor,
      };

    case 'ANSWER_ACCEPTED': {
      if (!state.question || state.question.id !== action.questionId) return state;
      return {
        ...state,
        answered: true,
        selectedIndex: action.selectedIndex,
        you: { ...state.you, answeredCurrent: true },
      };
    }

    case 'ANSWER_ALREADY_RECORDED': {
      if (!state.question || state.question.id !== action.questionId) return state;
      return {
        ...state,
        answered: true,
        selectedIndex: action.selectedIndex ?? state.selectedIndex,
        you: { ...state.you, answeredCurrent: true },
      };
    }

    default:
      return state;
  }
}
