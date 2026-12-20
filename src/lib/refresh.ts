import type { TokenResponse } from '../types/api';
import { API_V1 } from './config';
import { ApiError } from './errors';
import { clearSession, getSession, syncFromStorage, updateTokens } from './authStore';

const REFRESH_LOCK = 'quiz-arena-auth-refresh';

let inflight: Promise<string | null> | null = null;

function parseRetryAfter(value: string | null): number | undefined {
  if (!value) return undefined;
  const seconds = Number(value);
  return Number.isFinite(seconds) && seconds >= 0 ? seconds : undefined;
}

async function performRefresh(): Promise<string | null> {
  const requested = getSession();
  if (!requested) return null;

  const run = async (): Promise<string | null> => {
    // Another tab may have rotated the refresh token while we waited for the lock.
    syncFromStorage();
    const latest = getSession();
    if (!latest) return null;
    if (latest.refreshToken !== requested.refreshToken && Date.now() < latest.refreshAt) {
      return latest.accessToken;
    }

    let response: Response;
    try {
      response = await fetch(`${API_V1}/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken: latest.refreshToken }),
      });
    } catch {
      throw new ApiError(0, 'NETWORK_ERROR', 'Cannot reach the Quiz Arena server.');
    }

    if (response.ok) {
      const tokens = (await response.json()) as TokenResponse;
      updateTokens(tokens);
      return tokens.accessToken;
    }

    let code = 'REFRESH_INVALID';
    let message = 'Your session is no longer valid.';
    let reused = false;
    try {
      const body = (await response.json()) as { error?: { code?: string; message?: string } };
      code = body.error?.code ?? code;
      message = body.error?.message ?? message;
      reused = code === 'REFRESH_REUSED';
    } catch {
      // Keep defaults when the body is not JSON.
    }

    if (response.status === 401) {
      clearSession(
        reused
          ? 'Your session was ended because the refresh token was reused. Please log in again.'
          : 'Your session expired. Please log in again.',
      );
      return null;
    }

    throw new ApiError(response.status, code, message, {
      retryAfter: parseRetryAfter(response.headers.get('Retry-After')),
    });
  };

  // Web Locks serialize refreshes across tabs so single-use refresh tokens are
  // never spent twice (which the server treats as reuse and revokes everything).
  if (typeof navigator !== 'undefined' && navigator.locks?.request) {
    return navigator.locks.request(REFRESH_LOCK, run);
  }
  return run();
}

/** Single-flight refresh. Resolves with the new access token, or null when the session is gone. */
export function refreshAccessToken(): Promise<string | null> {
  if (!inflight) {
    inflight = performRefresh().finally(() => {
      inflight = null;
    });
  }
  return inflight;
}

/** Returns a usable access token, refreshing first when it is at (or near) expiry. */
export async function getFreshAccessToken(options: { force?: boolean } = {}): Promise<string | null> {
  const session = getSession();
  if (!session) return null;
  if (!options.force && Date.now() < session.refreshAt) return session.accessToken;
  return refreshAccessToken();
}
