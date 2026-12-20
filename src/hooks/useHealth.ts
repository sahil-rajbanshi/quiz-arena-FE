import { useCallback, useEffect, useRef, useState } from 'react';
import { healthApi } from '../api/client';
import type { HealthResponse } from '../types/api';

interface HealthState {
  health: HealthResponse | null;
  error: unknown;
  loading: boolean;
  refresh: () => void;
}

/** Polls GET /health every `intervalMs` (set to 0 to disable polling). */
export function useHealth(intervalMs = 30_000): HealthState {
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [loading, setLoading] = useState(true);
  const [version, setVersion] = useState(0);
  const controllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    let disposed = false;
    let timer: number | undefined;

    const check = async () => {
      controllerRef.current?.abort();
      const controller = new AbortController();
      controllerRef.current = controller;
      if (!health) setLoading(true);
      try {
        const data = await healthApi.get(controller.signal);
        if (disposed || controller.signal.aborted) return;
        setHealth(data);
        setError(null);
      } catch (err) {
        if (disposed || controller.signal.aborted) return;
        setError(err);
      } finally {
        if (!disposed) setLoading(false);
      }
    };

    void check();
    if (intervalMs > 0) {
      timer = window.setInterval(() => void check(), intervalMs);
    }

    return () => {
      disposed = true;
      if (timer) window.clearInterval(timer);
      controllerRef.current?.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [intervalMs, version]);

  const refresh = useCallback(() => setVersion((value) => value + 1), []);

  return { health, error, loading, refresh };
}
