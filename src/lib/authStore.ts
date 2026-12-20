import type { AuthResponse, PrivateUser, TokenResponse } from '../types/api';

export const AUTH_STORAGE_KEY = 'quiz-arena.session.v1';

export interface AuthSession {
  user: PrivateUser;
  accessToken: string;
  refreshToken: string;
  /** Local ms epoch when the access token expires. */
  accessTokenExpiresAt: number;
  /** Local ms epoch when we should proactively refresh the access token. */
  refreshAt: number;
  /** Local ms epoch when the refresh token expires (best effort). */
  refreshTokenExpiresAt: number | null;
}

function timing(expiresInSec: number, refreshTokenExpiresAt: string) {
  const ttlMs = Math.max(0, expiresInSec * 1000);
  const now = Date.now();
  // Refresh a bit early: 60 s for the default 15 min token, 25% for very short TTLs.
  const skew = Math.min(60_000, Math.floor(ttlMs * 0.25));
  const parsedRefresh = Date.parse(refreshTokenExpiresAt);
  return {
    accessTokenExpiresAt: now + ttlMs,
    refreshAt: now + Math.max(0, ttlMs - skew),
    refreshTokenExpiresAt: Number.isFinite(parsedRefresh) ? parsedRefresh : null,
  };
}

export function sessionFromAuthResponse(data: AuthResponse): AuthSession {
  return {
    user: data.user,
    accessToken: data.accessToken,
    refreshToken: data.refreshToken,
    ...timing(data.expiresIn, data.refreshTokenExpiresAt),
  };
}

function isSession(value: unknown): value is AuthSession {
  if (!value || typeof value !== 'object') return false;
  const s = value as Partial<AuthSession>;
  return (
    typeof s.accessToken === 'string' &&
    typeof s.refreshToken === 'string' &&
    typeof s.accessTokenExpiresAt === 'number' &&
    typeof s.refreshAt === 'number' &&
    !!s.user &&
    typeof s.user.id === 'string' &&
    typeof s.user.username === 'string'
  );
}

/**
 * Session state lives outside React so both the REST client and the Socket.io
 * layer read and rotate the same tokens. Components subscribe via
 * useSyncExternalStore.
 */
let current: AuthSession | null = null;
let lastRaw: string | null = null;
let notice: string | null = null;
const listeners = new Set<() => void>();

function readStorage(): string | null {
  try {
    return localStorage.getItem(AUTH_STORAGE_KEY);
  } catch {
    return null;
  }
}

function parseRaw(raw: string | null): AuthSession | null {
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    return isSession(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function init() {
  lastRaw = readStorage();
  current = parseRaw(lastRaw);
}

if (typeof window !== 'undefined') init();

function emit() {
  for (const listener of listeners) listener();
}

function persist(session: AuthSession | null) {
  const raw = session ? JSON.stringify(session) : null;
  lastRaw = raw;
  try {
    if (raw) localStorage.setItem(AUTH_STORAGE_KEY, raw);
    else localStorage.removeItem(AUTH_STORAGE_KEY);
  } catch {
    // Storage can be unavailable (private mode); the in-memory session still works.
  }
}

export function subscribeSession(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getSession(): AuthSession | null {
  return current;
}

export function setSession(session: AuthSession | null): void {
  current = session;
  persist(session);
  emit();
}

export function updateTokens(tokens: TokenResponse): void {
  if (!current) return;
  setSession({
    ...current,
    accessToken: tokens.accessToken,
    refreshToken: tokens.refreshToken,
    ...timing(tokens.expiresIn, tokens.refreshTokenExpiresAt),
  });
}

export function updateSessionUser(user: PrivateUser): void {
  if (!current) return;
  setSession({ ...current, user });
}

/** Clear the session. Pass `notice` to tell the user why they were logged out. */
export function clearSession(noticeMessage?: string): void {
  if (noticeMessage) notice = noticeMessage;
  if (current || lastRaw) setSession(null);
  else emit();
}

export function takeSessionNotice(): string | null {
  const value = notice;
  notice = null;
  return value;
}

/** Pull changes written by another tab (login, logout, token rotation). */
export function syncFromStorage(): void {
  const raw = readStorage();
  if (raw === lastRaw) return;
  lastRaw = raw;
  current = parseRaw(raw);
  emit();
}
