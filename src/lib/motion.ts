import {
  animate,
  scrambleText,
  stagger as animeStagger,
  type AnimationParams,
  type JSAnimation,
} from 'animejs';

const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';
const ENTRANCE_STYLE_PROPS = ['opacity', 'transform', 'filter'] as const;

/** True when the visitor asked the OS/browser to minimise motion. */
export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia(REDUCED_MOTION_QUERY).matches;
}

type TargetList = HTMLElement | HTMLElement[] | null | undefined;

function toList(targets: TargetList): HTMLElement[] {
  if (!targets) return [];
  return Array.isArray(targets) ? targets.filter(Boolean) : [targets];
}

function clearInlineStyles(elements: HTMLElement[], props: readonly string[] = ENTRANCE_STYLE_PROPS): void {
  for (const element of elements) {
    for (const prop of props) element.style.removeProperty(prop);
  }
}

export interface EntranceOptions {
  duration?: number;
  /** Wait before the first element starts (ms). */
  delay?: number;
  /** Pause between each element when animating a list (ms). */
  step?: number;
  stepFrom?: 'first' | 'center' | 'last';
  /** Vertical offset to rise from (px). Pass 0 for a pure fade. */
  y?: number;
  /** Horizontal offset to slide in from (px). */
  x?: number;
  /** Scale to grow from; omit for no scale. */
  scaleFrom?: number;
  /** 3D tilt to unfold from (degrees). */
  rotateX?: number;
  rotateY?: number;
  /** CSS transform-origin used while the entrance plays. */
  transformOrigin?: string;
  ease?: string;
  /** Called after the animation settles and inline motion styles are cleared. */
  onComplete?: () => void;
}

/**
 * Fade + lift (and optionally slide/tilt/scale) elements into place with anime.js.
 * Inline styles are removed once the animation settles so CSS hover/active
 * transforms keep working. Returns null when reduced motion is requested, so
 * callers can skip creating work and the plain CSS layout stays intact.
 */
export function enter(targets: TargetList, options: EntranceOptions = {}): JSAnimation | null {
  const elements = toList(targets);
  if (elements.length === 0 || prefersReducedMotion()) return null;

  const {
    duration = 380,
    delay = 0,
    step,
    stepFrom = 'first',
    y = 14,
    x,
    scaleFrom,
    rotateX,
    rotateY,
    transformOrigin,
    ease = 'outCubic',
    onComplete,
  } = options;

  const params: AnimationParams = {
    opacity: [0, 1],
    translateY: [y, 0],
    duration,
    ease,
    onComplete: () => {
      clearInlineStyles(elements);
      onComplete?.();
    },
  };
  if (step !== undefined) {
    params.delay = animeStagger(step, { start: delay, from: stepFrom });
  } else if (delay) {
    params.delay = delay;
  }
  if (x !== undefined) params.translateX = [x, 0];
  if (scaleFrom !== undefined) params.scale = [scaleFrom, 1];
  if (rotateX !== undefined) params.rotateX = [rotateX, 0];
  if (rotateY !== undefined) params.rotateY = [rotateY, 0];
  if (transformOrigin) {
    for (const element of elements) element.style.transformOrigin = transformOrigin;
    const previousComplete = params.onComplete as () => void;
    params.onComplete = () => {
      for (const element of elements) element.style.removeProperty('transform-origin');
      previousComplete();
    };
  }

  return animate(elements, params);
}

export interface PopOptions {
  /** Scale value the element starts from (e.g. 0.6 grows in, 1.12 settles back). */
  scaleFrom?: number;
  rotateFrom?: number;
  duration?: number;
  delay?: number;
  ease?: string;
}

/**
 * Scale/rotate pop with anime.js. Does not touch opacity, so it works both as
 * an entrance and as a subtle pulse on an already-visible control.
 */
export function pop(target: TargetList, options: PopOptions = {}): JSAnimation | null {
  const element = toList(target)[0];
  if (!element || prefersReducedMotion()) return null;

  const {
    scaleFrom = 0.72,
    rotateFrom = 0,
    duration = 420,
    delay = 0,
    ease = 'outBack',
  } = options;

  const params: AnimationParams = {
    scale: [scaleFrom, 1],
    duration,
    ease,
  };
  if (rotateFrom) params.rotate = [rotateFrom, 0];
  if (delay) params.delay = delay;
  params.onComplete = () => {
    clearInlineStyles([element]);
    if (rotateFrom) element.style.removeProperty('rotate');
  };

  return animate(element, params);
}

export interface ScrambleOptions {
  /** Final text. Omit to keep the element's current text. */
  text?: string;
  /** Character set or named group ('uppercase', 'lowercase', 'numbers', 'symbols', 'blocks', 'shades'). */
  chars?: string;
  duration?: number;
  delay?: number;
  ease?: string;
  /** Show a trailing cursor character while scrambling. */
  cursor?: boolean | string;
  revealRate?: number;
  settleRate?: number;
  settleDuration?: number;
  from?: 'left' | 'right' | 'center' | 'random';
  /** Accessible label written onto the element so screen readers skip the transient decode. */
  ariaLabel?: string;
  onComplete?: () => void;
}

/**
 * Decode-style text reveal using anime.js scrambleText. The original text is
 * restored exactly once the effect finishes. Returns null under reduced motion.
 */
export function scramble(target: HTMLElement | null | undefined, options: ScrambleOptions = {}): JSAnimation | null {
  if (!target || prefersReducedMotion()) return null;
  const {
    text,
    chars = 'a-zA-Z0-9!%#_',
    duration = 900,
    delay = 0,
    ease = 'linear',
    cursor = false,
    revealRate = 55,
    settleRate = 28,
    settleDuration = 260,
    from = 'left',
    ariaLabel,
    onComplete,
  } = options;

  const finalText = text ?? target.textContent ?? '';
  const previousAria = target.getAttribute('aria-label');
  if (ariaLabel) target.setAttribute('aria-label', ariaLabel);

  return animate(target, {
    innerHTML: scrambleText({
      text: finalText,
      chars,
      duration,
      delay,
      ease,
      cursor,
      revealRate,
      settleRate,
      settleDuration,
      from,
    }),
    onComplete: () => {
      // Guarantee the final text even if font/space handling shifted a glyph.
      target.textContent = finalText;
      if (ariaLabel) {
        if (previousAria === null) target.removeAttribute('aria-label');
        else target.setAttribute('aria-label', previousAria);
      }
      onComplete?.();
    },
  });
}

export interface CountUpOptions {
  duration?: number;
  ease?: string;
  format?: (value: number) => string;
  delay?: number;
  onComplete?: () => void;
}

/**
 * Tween a number and write its formatted value into an element's text.
 * Jumps straight to the final value when reduced motion is requested.
 */
export function countUp(
  element: HTMLElement | null | undefined,
  from: number,
  to: number,
  options: CountUpOptions = {},
): JSAnimation | null {
  if (!element) return null;
  const { duration = 760, ease = 'outCubic', format = defaultFormat, delay = 0, onComplete } = options;

  if (prefersReducedMotion() || from === to) {
    element.textContent = format(to);
    onComplete?.();
    return null;
  }

  const state = { value: from };
  element.textContent = format(from);
  return animate(state, {
    value: to,
    duration,
    delay,
    ease,
    onUpdate: () => {
      element.textContent = format(state.value);
    },
    onComplete: () => {
      element.textContent = format(to);
      onComplete?.();
    },
  });
}

function defaultFormat(value: number): string {
  return Math.round(value).toLocaleString();
}

/** Cancel an animation on unmount without snapping visible elements back. */
export function cancelAnimation(animation: JSAnimation | null | undefined): void {
  if (animation && !animation.completed) {
    animation.revert();
  }
}
