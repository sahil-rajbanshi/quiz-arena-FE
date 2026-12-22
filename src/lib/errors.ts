import type { ValidationDetail } from '../types/api';

/** Error thrown for every non-2xx REST response (or a network failure). */
export class ApiError extends Error {
  status: number;
  code: string;
  details?: ValidationDetail[];
  retryAfter?: number;

  constructor(
    status: number,
    code: string,
    message: string,
    options: { details?: ValidationDetail[]; retryAfter?: number } = {},
  ) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = options.details;
    this.retryAfter = options.retryAfter;
  }
}

export function isApiError(error: unknown): error is ApiError {
  return error instanceof ApiError;
}

export function isAbortError(error: unknown): boolean {
  return error instanceof DOMException && error.name === 'AbortError';
}

export function formatWait(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return 'a moment';
  if (seconds < 60) return `${Math.ceil(seconds)} second${Math.ceil(seconds) === 1 ? '' : 's'}`;
  const minutes = Math.ceil(seconds / 60);
  if (minutes < 60) return `${minutes} minute${minutes === 1 ? '' : 's'}`;
  const hours = Math.ceil(minutes / 60);
  return `${hours} hour${hours === 1 ? '' : 's'}`;
}

const CODE_MESSAGES: Record<string, string> = {
  NETWORK_ERROR: 'Cannot reach the Quiz Arena server. Is the backend running?',
  AUTH_RATE_LIMITED: 'Too many authentication attempts. Please wait a bit and try again.',
  ROOM_RATE_LIMITED: 'You are creating rooms too quickly. Try again shortly.',
  ROOM_LOOKUP_RATE_LIMITED: 'Too many room lookups. Try again shortly.',
  RATE_LIMITED: 'Slow down a little — too many requests.',
  EMAIL_TAKEN: 'That email is already registered. Try logging in instead.',
  USERNAME_TAKEN: 'That username is already taken. Pick another one.',
  INVALID_CREDENTIALS: 'Incorrect email or password.',
  REFRESH_REUSED: 'Your session was ended for security. Please log in again.',
  REFRESH_EXPIRED: 'Your session expired. Please log in again.',
  REFRESH_INVALID: 'Your session is no longer valid. Please log in again.',
  AUTH_EXPIRED: 'Your session expired. Please log in again.',
  AUTH_INVALID: 'Your session is no longer valid. Please log in again.',
  AUTH_MISSING: 'Please log in to continue.',
  AUTH_MALFORMED: 'Please log in to continue.',
  AUTH_USER_NOT_FOUND: 'This account no longer exists. Please log in again.',
  QUIZ_NOT_FOUND: 'Quiz not found. It may have been deleted or is private.',
  QUIZ_FORBIDDEN: 'You can only do that with your own quizzes.',
  QUIZ_IN_USE: 'This quiz is being used by a lobby or live game. Finish or cancel those rooms first.',
  ROOM_NOT_FOUND: 'Room not found. Check the code and try again.',
  ROOM_NOT_JOINABLE: 'This room is no longer accepting players.',
  ROOM_TIME_EXPIRED: 'This room has reached its time limit. Wait for the host to add more time.',
  ROOM_NOT_EXTENDABLE: 'This room’s time limit cannot be extended right now.',
  ROOM_NOT_REOPENABLE: 'Only a finished persistent room can be reopened for another round.',
  ROOM_CONFLICT: 'The room changed while you were updating it. Please try again.',
  INVALID_CURSOR: 'Could not load earlier messages from that point.',
  ROOM_FULL: 'This room is full.',
  ROOM_NOT_CANCELLABLE: 'This room can no longer be cancelled.',
  NOT_HOST: 'Only the host can do that.',
  NOT_A_PARTICIPANT: 'Only players and the host of this game can see that.',
  GAME_NOT_FINISHED: 'Results are available once the game finishes.',
  INVITE_EXPIRED: 'This invite link has expired.',
  INVITE_INVALID: 'This invite link is not valid for this room.',
  INVITE_NOT_FOUND: 'This room has no invite link.',
  USER_NOT_FOUND: 'User not found.',
  NOT_FOUND: 'That page does not exist.',
  INTERNAL_ERROR: 'The server hit an unexpected error. Please try again.',
};

/** Human-friendly message for an ApiError (keeps specific server messages when useful). */
export function describeError(error: unknown): string {
  if (!isApiError(error)) {
    if (error instanceof Error && error.message) return error.message;
    return 'Something went wrong. Please try again.';
  }
  if (error.status === 429 || error.retryAfter) {
    const base = CODE_MESSAGES[error.code] ?? 'Too many requests.';
    if (error.retryAfter) return `${base} Try again in ${formatWait(error.retryAfter)}.`;
    return base;
  }
  // Unknown codes fall back to the server's message; known codes get curated copy.
  const mapped = CODE_MESSAGES[error.code];
  if (mapped) return mapped;
  return error.message || 'Something went wrong. Please try again.';
}

/** Detail messages formatted for display under a form-level alert. */
export function describeDetails(error: unknown): string[] {
  if (!isApiError(error) || !error.details) return [];
  return error.details.map((detail) => {
    const path = detail.path ? `${detail.path}: ` : '';
    return `${path}${detail.message}`;
  });
}
