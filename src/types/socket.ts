/** Socket.io events, ack envelopes and payload shapes (see docs/socket-events.md). */

import type { ChatMessage, ValidationDetail } from './api';

export interface AckSuccess<T> {
  ok: true;
  data: T;
}

export interface AckFailure {
  ok: false;
  error: {
    code: string;
    message: string;
    details?: ValidationDetail[];
  };
}

export type AckResponse<T> = AckSuccess<T> | AckFailure;

/* ------------------------------ client -> server ----------------------------- */

export interface RoomJoinPayload {
  code: string;
  token?: string;
  asPlayer?: boolean;
}

export interface HostPlayPayload {
  playing: boolean;
}

export interface HostPlayData {
  playing: boolean;
  observer: boolean;
}

export interface RoomExtendPayload {
  addMinutes: number;
}

export interface RoomReopenPayload {
  quizId?: string;
}

export interface RoomStopData {
  code: string;
  stopped: boolean;
}

export interface ChatSendPayload {
  text: string;
}

export interface ChatSendData {
  message: ChatMessage;
}

export interface ChatHistoryPayload {
  limit?: number;
  before?: string;
}

export interface RoomJoinData {
  code: string;
  restored: boolean;
  asHost: boolean;
  observer: boolean;
}

export interface RoomLeaveData {
  left: boolean;
  closed?: boolean;
}

export interface GameStartData {
  code: string;
  totalQuestions: number;
  startedAt: string;
}

export interface AnswerSubmitPayload {
  questionId: string;
  selectedIndex: number;
}

export interface AnswerSubmitData {
  accepted: true;
}

/* ------------------------------ server -> client ----------------------------- */

export type RoomPhase = 'lobby' | 'question' | 'interlude' | 'finished' | 'expired' | 'closed';

export interface PlayerState {
  userId: string;
  username: string;
  score: number;
  connected: boolean;
  joinedAt: string;
}

export interface RoomSettingsState {
  maxPlayers: number;
  interludeSec: number;
  hostPlays?: boolean;
  roomTimeLimitMin?: number | null;
}

export interface SelfState {
  id: string;
  username: string | null;
  score: number;
  isHost: boolean;
  isPlaying?: boolean;
  answeredCurrent: boolean;
}

export interface CurrentQuestionSnapshot {
  id: string;
  index: number;
  total: number;
  text: string;
  options: string[];
  timeLimitSec: number;
  points: number;
  startedAt: string;
  endsAt: string;
  closed: boolean;
  answered: boolean;
}

export interface RoomStateEvent {
  code: string;
  status: 'lobby' | 'active' | 'finished' | 'cancelled' | 'expired';
  quizTitle: string;
  hostId: string;
  persistent?: boolean;
  roomExpiresAt?: string | null;
  roomExpiredAt?: string | null;
  canExtend?: boolean;
  settings: RoomSettingsState;
  players: PlayerState[];
  leaderboard: import('./api').LeaderboardEntry[];
  you: SelfState;
  currentQuestion: CurrentQuestionSnapshot | null;
  startedAt: string | null;
  finishedAt: string | null;
  serverNow: string;
}

export interface RoomUpdatedEvent {
  code: string;
  status: 'lobby' | 'active' | 'finished' | 'cancelled' | 'expired';
  quizTitle: string;
  hostId: string;
  persistent?: boolean;
  roomExpiresAt?: string | null;
  roomExpiredAt?: string | null;
  settings: RoomSettingsState;
  players: PlayerState[];
  startedAt: string | null;
  finishedAt: string | null;
  serverNow: string;
}

export interface HostChangedEvent {
  code: string;
  hostId: string;
  username: string;
}

export interface GameStartedEvent {
  code: string;
  quizTitle: string;
  totalQuestions: number;
  startedAt: string;
  serverNow: string;
}

export interface QuestionStartEvent {
  index: number;
  total: number;
  question: {
    id: string;
    text: string;
    options: string[];
    timeLimitSec: number;
    points: number;
  };
  startedAt: string;
  endsAt: string;
  serverNow: string;
}

export interface AnswerCountEvent {
  questionId: string;
  index: number;
  answered: number;
  total: number;
}

export interface QuestionEndPlayer {
  userId: string;
  username: string;
  score: number;
  answered: boolean;
  selectedIndex: number | null;
  isCorrect: boolean;
  pointsAwarded: number;
  responseTimeMs: number | null;
}

export interface QuestionEndEvent {
  index: number;
  total: number;
  correctIndex: number;
  correctOption: string;
  players: QuestionEndPlayer[];
  leaderboard: import('./api').LeaderboardEntry[];
  serverNow: string;
}

export interface GameFinishedEvent {
  code: string;
  quizTitle: string;
  finishedAt: string;
  totalQuestions: number;
  leaderboard: import('./api').LeaderboardEntry[];
  winners: import('./api').LeaderboardEntry[];
  serverNow: string;
}

export type RoomClosedReason = 'cancelled' | 'host_left' | 'expired' | (string & {});

export interface RoomClosedEvent {
  code: string;
  reason: RoomClosedReason;
}

export interface RoomTimeExpiredEvent {
  code: string;
  roomExpiresAt: string;
  expiredAt: string;
  previousStatus: 'lobby' | 'active' | 'finished';
  canExtend: boolean;
  serverNow: string;
}

export interface RoomExtendedEvent {
  code: string;
  roomExpiresAt: string;
  addedMinutes: number;
  status: 'lobby' | 'active' | 'finished';
  previousStatus: 'lobby' | 'active' | 'finished';
  restoredFromExpiry: boolean;
  serverNow: string;
}

export interface RoomReopenedEvent {
  code: string;
  status: 'lobby';
  quizId: string;
  quizTitle: string;
  serverNow: string;
}
