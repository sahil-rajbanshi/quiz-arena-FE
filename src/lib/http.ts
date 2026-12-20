import type { ErrorBody } from '../types/api';
import { clearSession, getSession } from './authStore';
import { API_BASE_URL, API_V1 } from './config';
import { ApiError } from './errors';
import { getFreshAccessToken, refreshAccessToken } from './refresh';

type QueryValue = string | number | boolean | undefined | null;
type Method = 'GET' | 'POST' | 'PATCH' | 'DELETE' | 'PUT';

export interface RequestOptions {
  method?: Method;
  body?: unknown;
  query?: Record<string, QueryValue>;
  /**
   * `required` — must be authenticated (token auto-refreshes).
   * `optional` — send the token when logged in (public endpoints with owner extras).
   * `none` — never send a token.
   */
  auth?: 'required' | 'optional' | 'none';
  signal?: AbortSignal;
}

const AUTH_RETRY_CODES = new Set(['AUTH_EXPIRED', 'AUTH_INVALID', 'AUTH_MALFORMED', 'AUTH_MISSING']);

function buildUrl(path: string, query?: Record<string, QueryValue>): string {
  const url = /^https?:\/\//.test(path)
    ? path
    : `${API_V1}${path.startsWith('/') ? path : `/${path}`}`;
  if (!query) return url;
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value === undefined || value === null || value === '') continue;
    params.set(key, String(value));
  }
  const qs = params.toString();
  return qs ? `${url}?${qs}` : url;
}

function parseRetryAfter(value: string | null): number | undefined {
  if (!value) return undefined;
  const seconds = Number(value);
  return Number.isFinite(seconds) && seconds >= 0 ? seconds : undefined;
}

async function parseBody(response: Response): Promise<unknown> {
  const text = await response.text();
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

function toApiError(status: number, payload: unknown, retryAfter?: number): ApiError {
  const err = (payload as ErrorBody | null)?.error;
  return new ApiError(
    status,
    err?.code ?? (status === 429 ? 'RATE_LIMITED' : 'INTERNAL_ERROR'),
    err?.message ?? `Request failed (${status})`,
    { details: err?.details, retryAfter },
  );
}

function errorCode(payload: unknown): string | undefined {
  return (payload as ErrorBody | null)?.error?.code;
}

async function send(
  url: string,
  method: Method,
  body: unknown,
  token: string | null,
  signal?: AbortSignal,
): Promise<Response> {
  try {
    return await fetch(url, {
      method,
      headers: {
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal,
    });
  } catch (error) {
    if (signal?.aborted || (error instanceof DOMException && error.name === 'AbortError')) {
      throw error;
    }
    throw new ApiError(
      0,
      'NETWORK_ERROR',
      'Cannot reach the Quiz Arena server. Is the backend running?',
    );
  }
}

/**
 * REST client for the Quiz Arena API.
 *
 * - attaches `Authorization: Bearer <accessToken>` when a session exists
 * - transparently refreshes expired access tokens and retries once
 * - funnels every failure into an ApiError with the server's error code
 */
export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { method = 'GET', body, query, auth = 'optional', signal } = options;
  const url = buildUrl(path, query);

  let token: string | null = null;
  if (auth !== 'none') {
    try {
      token = await getFreshAccessToken();
    } catch (error) {
      if (auth === 'required') throw error;
      // Public endpoint: if refreshing is rate limited or offline, try the current token.
      token = getSession()?.accessToken ?? null;
    }
    if (auth === 'required' && !token) {
      throw new ApiError(401, 'AUTH_MISSING', 'Please log in to continue.');
    }
  }

  let response = await send(url, method, body, token, signal);
  let payload = response.status === 204 ? null : await parseBody(response);

  if (response.status === 401 && token) {
    const code = errorCode(payload);
    if (code === 'AUTH_USER_NOT_FOUND') {
      clearSession('This account no longer exists. Please log in again.');
    } else if (code && AUTH_RETRY_CODES.has(code)) {
      let refreshed: string | null;
      try {
        refreshed = await refreshAccessToken();
      } catch (error) {
        if (auth === 'required') throw error;
        refreshed = null;
      }

      if (refreshed) {
        response = await send(url, method, body, refreshed, signal);
        payload = response.status === 204 ? null : await parseBody(response);
      } else if (auth === 'optional') {
        // The session is gone; retry anonymously so public data still loads.
        response = await send(url, method, body, null, signal);
        payload = response.status === 204 ? null : await parseBody(response);
      }
    }
  }

  if (response.status === 204) return undefined as T;

  if (!response.ok) {
    throw toApiError(response.status, payload, parseRetryAfter(response.headers.get('Retry-After')));
  }

  return payload as T;
}

export { API_BASE_URL };
