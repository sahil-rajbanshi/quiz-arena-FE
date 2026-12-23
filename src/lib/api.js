import { io } from 'socket.io-client';

export const API_ORIGIN = (import.meta.env.VITE_API_URL || 'http://localhost:3000').replace(
  /\/$/,
  '',
);
const SESSION_KEY = 'quiz-arena-session';
export function readSession() {
  try {
    return JSON.parse(localStorage.getItem(SESSION_KEY) || 'null');
  } catch {
    return null;
  }
}
export function writeSession(session) {
  if (session) localStorage.setItem(SESSION_KEY, JSON.stringify(session));
  else localStorage.removeItem(SESSION_KEY);
  window.dispatchEvent(new Event('arena-session'));
}
let refreshing;
export async function refreshSession() {
  if (!refreshing) {
    const requestedToken = readSession()?.refreshToken;
    const refresh = async () => {
      const session = readSession();
      if (!session?.refreshToken) throw new Error('Please sign in again.');
      // Another tab may have refreshed while this tab waited for the lock.
      if (session.refreshToken !== requestedToken) return session.accessToken;
      const response = await fetch(API_ORIGIN + '/api/v1/auth/refresh', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken: session.refreshToken }),
      });
      if (!response.ok) {
        if (response.status === 401 || response.status === 403 || response.status === 400) {
          writeSession(null);
          throw new Error('Please sign in again.');
        }
        throw new Error('Session refresh is temporarily unavailable.');
      }
      const tokens = await response.json();
      writeSession({ ...session, ...tokens });
      return tokens.accessToken;
    };
    refreshing = (
      navigator.locks ? navigator.locks.request('quiz-arena-session-refresh', refresh) : refresh()
    ).finally(() => {
      refreshing = null;
    });
  }
  return refreshing;
}
export async function api(path, { method = 'GET', body, signal, retry = true } = {}) {
  const session = readSession();
  const headers = { 'Content-Type': 'application/json' };
  if (session?.accessToken) headers.Authorization = 'Bearer ' + session.accessToken;
  let response;
  try {
    response = await fetch(API_ORIGIN + '/api/v1' + path, {
      method,
      headers,
      signal,
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    });
  } catch (error) {
    if (error.name === 'AbortError') throw error;
    throw new Error('Cannot reach the arena server. Check your connection and try again.');
  }
  if (response.status === 401 && session?.refreshToken && retry && !path.startsWith('/auth/')) {
    await refreshSession();
    return api(path, { method, body, signal, retry: false });
  }
  if (response.status === 204) return null;
  const data = await response.json().catch(() => ({}));
  if (!response.ok)
    throw new Error(data.error?.message || 'Something went wrong. Please try again.');
  return data;
}
export function connectArena() {
  return io(API_ORIGIN, { autoConnect: false, auth: { token: readSession()?.accessToken } });
}
export function sendEvent(socket, event, payload = {}) {
  return new Promise((resolve, reject) => {
    if (!socket?.connected)
      return reject(
        Object.assign(new Error('Connection lost. Reconnect and try again.'), {
          code: 'DISCONNECTED',
        }),
      );
    socket.timeout(8000).emit(event, payload, (error, ack) => {
      if (error)
        return reject(
          Object.assign(new Error('The server did not respond. Try again.'), {
            code: 'ACK_TIMEOUT',
          }),
        );
      if (!ack?.ok)
        return reject(
          Object.assign(new Error(ack?.error?.message || 'The action could not be completed.'), {
            code: ack?.error?.code,
          }),
        );
      resolve(ack.data);
    });
  });
}
