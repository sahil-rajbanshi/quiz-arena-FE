/** REST payload shapes, mirroring the backend serializers and docs/openapi.yaml. */

export interface ValidationDetail {
  path: string;
  message: string;
}

export interface ErrorBody {
  error: {
    code: string;
    message: string;
    details?: ValidationDetail[];
  };
}

export interface UserStats {
  gamesPlayed: number;
  gamesWon: number;
  totalScore: number;
}

export interface PublicUser {
  id: string;
  username: string;
  avatarUrl: string | null;
  stats: UserStats;
  createdAt: string;
}

export interface PrivateUser extends PublicUser {
  email: string;
}

export interface AuthResponse {
  user: PrivateUser;
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
  refreshTokenExpiresAt: string;
}

export interface TokenResponse {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
  refreshTokenExpiresAt: string;
}

export interface RegisterInput {
  username: string;
  email: string;
  password: string;
}

export interface LoginInput {
  email: string;
  password: string;
}

export interface UpdateMeInput {
  username?: string;
  avatarUrl?: string | null;
}

/* ---------------------------------- Quizzes --------------------------------- */

export type QuizVisibility = 'public' | 'private';

export interface QuestionInput {
  text: string;
  options: string[];
  correctIndex: number;
  timeLimitSec: number;
  points: number;
}

export interface QuizQuestion {
  id: string | null;
  text: string;
  options: string[];
  timeLimitSec: number;
  points: number;
  /** Only present when the caller owns the quiz. */
  correctIndex?: number;
}

export interface QuizSummary {
  id: string;
  owner: string;
  ownerUsername: string | null;
  title: string;
  description: string | null;
  category: string | null;
  tags: string[];
  visibility: QuizVisibility;
  timesPlayed: number;
  questionCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface Quiz extends QuizSummary {
  questions: QuizQuestion[];
}

export interface QuizInput {
  title: string;
  description?: string;
  category?: string;
  tags?: string[];
  visibility?: QuizVisibility;
  questions: QuestionInput[];
}

export interface QuizUpdateInput {
  title?: string;
  description?: string | null;
  category?: string | null;
  tags?: string[];
  visibility?: QuizVisibility;
  questions?: QuestionInput[];
}

export interface ListQuizzesQuery {
  page?: number;
  limit?: number;
  search?: string;
  category?: string;
}

export interface Paginated<T> {
  items: T[];
  page: number;
  limit: number;
  total: number;
  hasMore: boolean;
}

/* ----------------------------------- Rooms ---------------------------------- */

export type RoomStatus = 'lobby' | 'active' | 'finished' | 'cancelled' | 'expired';
export type InviteStatus = 'none' | 'valid' | 'expired' | 'invalid';

export interface CreateRoomInput {
  quizId: string;
  inviteTtlMin?: number;
  maxPlayers?: number;
  interludeSec?: number;
  hostPlays?: boolean;
  persistent?: boolean;
  roomTimeLimitMin?: number | null;
}

export interface CreatedRoom {
  room: {
    code: string;
    status: RoomStatus;
    quizId: string;
    quizTitle: string;
    hostId: string;
    persistent?: boolean;
    roomExpiresAt?: string | null;
    settings: {
      maxPlayers: number;
      interludeSec: number;
      inviteTtlMin: number;
      hostPlays?: boolean;
      roomTimeLimitMin?: number | null;
    };
  };
  invite: {
    link: string;
    expiresAt: string;
    ttlMin: number;
  };
}

export interface RoomPreview {
  code: string;
  status: RoomStatus;
  quiz: { id: string | null; title: string | null; category: string | null };
  host: { id: string | null; username: string | null };
  players: { count: number; max: number };
  joinable: boolean;
  inviteStatus: InviteStatus;
  persistent?: boolean;
  roomExpiresAt?: string | null;
  timeExpired?: boolean;
  createdAt: string;
}

export interface ExtendRoomResponse {
  room: import('./socket').RoomUpdatedEvent;
  extended: import('./socket').RoomExtendedEvent;
}

export interface ChatMessage {
  id: string;
  code: string;
  senderId: string;
  username: string;
  isHost: boolean;
  text: string;
  createdAt: string;
}

export interface ChatHistoryResponse {
  items: ChatMessage[];
  limit: number;
  hasMore: boolean;
  nextCursor: string | null;
}

export interface HostInvite {
  link: string;
  expiresAt: string;
  expired: boolean;
  joinable: boolean;
  status: RoomStatus;
}

export interface RenewedInvite {
  link: string;
  expiresAt: string;
  ttlMin: number;
}

export interface LeaderboardEntry {
  rank: number;
  userId: string;
  username: string;
  score: number;
  connected: boolean;
}

export interface GameResults {
  code: string;
  quizTitle: string;
  status: 'finished';
  finishedAt: string;
  totalQuestions: number | null;
  leaderboard: LeaderboardEntry[];
}

export interface ReviewQuestion {
  questionId: string;
  index: number;
  text: string;
  options: string[];
  correctIndex: number;
  selectedIndex: number | null;
  isCorrect: boolean;
  pointsAwarded: number;
  responseTimeMs: number | null;
}

export interface MyReview {
  code: string;
  quizTitle: string;
  finishedAt: string;
  score: number;
  rank: number | null;
  questions: ReviewQuestion[];
}

export interface AllAnswersEntry {
  userId: string;
  username: string | null;
  selectedIndex: number;
  isCorrect: boolean;
  pointsAwarded: number;
  responseTimeMs: number | null;
}

export interface AllAnswersQuestion {
  questionId: string;
  index: number;
  text: string;
  options: string[];
  correctIndex: number;
  answers: AllAnswersEntry[];
}

export interface AllAnswers {
  code: string;
  quizTitle: string;
  finishedAt: string;
  questions: AllAnswersQuestion[];
}

export interface GameHistoryItem {
  code: string;
  quizTitle: string;
  score: number;
  rank: number;
  totalPlayers: number;
  finishedAt: string;
  playedAt: string;
}

/* ----------------------------------- Health --------------------------------- */

export interface HealthResponse {
  status: 'ok' | 'degraded' | string;
  db: string;
  uptime: number;
  connections?: number;
  activeGames?: number;
  eventLoopLagMs?: { currentMs: number; maxMs: number };
  memoryMb?: { rss: number; heapUsed: number };
  dbPingMs?: number;
}
