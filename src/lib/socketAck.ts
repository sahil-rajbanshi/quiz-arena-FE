import type { Socket } from 'socket.io-client';
import type { AckResponse } from '../types/socket';

/**
 * Promise wrapper around a Socket.io acknowledgement callback.
 * The server always answers through the ack, even on errors; we still guard
 * against timeouts and offline sockets so the UI can never hang forever.
 */
export function emitAck<T>(
  socket: Socket,
  event: string,
  payload: unknown,
  timeoutMs = 8000,
): Promise<AckResponse<T>> {
  return new Promise((resolve) => {
    if (!socket.connected) {
      resolve({
        ok: false,
        error: { code: 'OFFLINE', message: 'You are not connected to the server.' },
      });
      return;
    }

    let settled = false;
    const finish = (response: AckResponse<T>) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      resolve(response);
    };

    const timer = window.setTimeout(() => {
      finish({
        ok: false,
        error: { code: 'TIMEOUT', message: 'The server did not respond in time. Please try again.' },
      });
    }, timeoutMs);

    try {
      socket.emit(event, payload, (response: AckResponse<T>) => {
        if (response && typeof response === 'object' && 'ok' in response) {
          finish(response);
        } else {
          finish({
            ok: false,
            error: { code: 'TIMEOUT', message: 'Unexpected response from the server.' },
          });
        }
      });
    } catch {
      finish({ ok: false, error: { code: 'OFFLINE', message: 'Could not reach the server.' } });
    }
  });
}
