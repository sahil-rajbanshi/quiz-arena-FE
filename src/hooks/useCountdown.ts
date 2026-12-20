import { useEffect, useState } from 'react';

/**
 * Milliseconds until `endsAtMs` (a server-clock timestamp), using a clock
 * offset computed from the event's `serverNow` so client clock skew is ignored.
 */
export function useCountdown(endsAtMs: number | null, clockOffsetMs: number): number {
  const [remaining, setRemaining] = useState(() =>
    endsAtMs === null ? 0 : Math.max(0, endsAtMs - (Date.now() + clockOffsetMs)),
  );

  useEffect(() => {
    if (endsAtMs === null) {
      setRemaining(0);
      return;
    }
    const compute = () => Math.max(0, endsAtMs - (Date.now() + clockOffsetMs));
    setRemaining(compute());
    const timer = window.setInterval(() => setRemaining(compute()), 100);
    return () => window.clearInterval(timer);
  }, [endsAtMs, clockOffsetMs]);

  return remaining;
}
