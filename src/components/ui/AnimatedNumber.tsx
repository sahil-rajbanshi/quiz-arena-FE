import { useEffect, useRef } from 'react';
import { countUp, prefersReducedMotion } from '../../lib/motion';

interface AnimatedNumberProps {
  value: number;
  /** Value to count up from on first render. Defaults to 0. */
  from?: number;
  duration?: number;
  delay?: number;
  /** Formats every intermediate frame. Keep it stable (module-level function). */
  format?: (value: number) => string;
  prefix?: string;
  suffix?: string;
  className?: string;
}

function defaultFormat(value: number): string {
  return Math.round(value).toLocaleString();
}

/**
 * Number that counts up to `value` with anime.js. The final value stays
 * available to assistive tech as plain text; the animated copy is hidden from
 * the accessibility tree so screen readers never hear every frame.
 */
export function AnimatedNumber({
  value,
  from = 0,
  duration = 760,
  delay = 0,
  format = defaultFormat,
  prefix,
  suffix,
  className,
}: AnimatedNumberProps) {
  const numberRef = useRef<HTMLSpanElement>(null);
  const previousRef = useRef(from);
  const initial = prefersReducedMotion() ? value : from;

  useEffect(() => {
    const element = numberRef.current;
    if (!element) return;
    const start = previousRef.current;
    const animation = countUp(element, start, value, {
      duration,
      delay,
      format,
      onComplete: () => {
        previousRef.current = value;
      },
    });
    return () => {
      if (animation && !animation.completed) animation.revert();
    };
  }, [value, duration, delay, format]);

  return (
    <span className={className}>
      <span className="sr-only">
        {prefix}
        {format(value)}
        {suffix}
      </span>
      <span aria-hidden="true">
        {prefix}
        <span ref={numberRef}>{format(initial)}</span>
        {suffix}
      </span>
    </span>
  );
}
