import { useEffect } from 'react';
import { createAnimatable, type AnimatableObject } from 'animejs';
import { prefersReducedMotion } from '../lib/motion';

type MotionKind = 'tilt' | 'magnetic';

interface MotionController {
  kind: MotionKind;
  animatable: AnimatableObject;
  resetTimer: number | null;
}

/**
 * Route-wide pointer polish powered by anime.js:
 * - [data-tilt] cards lean toward the cursor and expose --spot-x/--spot-y for
 *   a soft spotlight sheen. Leave resets the card with a smooth spring.
 * - [data-magnetic] buttons drift toward the cursor and settle back on leave.
 * Only runs for fine pointers and never when reduced motion is requested.
 */
export function useGlobalMotion(routeKey: string): void {
  useEffect(() => {
    if (prefersReducedMotion()) return;
    const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)');
    if (!finePointer.matches) return;

    const controllers = new Map<HTMLElement, MotionController>();
    const resetTimers = new Set<number>();

    /** Revert inline transforms once the settle animation ends so CSS :hover rules work again. */
    const scheduleRevert = (el: HTMLElement, controller: MotionController, delay: number) => {
      if (controller.resetTimer !== null) {
        window.clearTimeout(controller.resetTimer);
        resetTimers.delete(controller.resetTimer);
        controller.resetTimer = null;
      }
      const timer = window.setTimeout(() => {
        controller.resetTimer = null;
        resetTimers.delete(timer);
        if (controllers.get(el) !== controller) return;
        controller.animatable.revert();
        controllers.delete(el);
        el.style.removeProperty('transform');
      }, delay);
      controller.resetTimer = timer;
      resetTimers.add(timer);
    };

    const getController = (el: HTMLElement, kind: MotionKind): MotionController => {
      const existing = controllers.get(el);
      if (existing && existing.kind === kind) {
        // The pointer came back while a reset was pending — keep the controller alive.
        if (existing.resetTimer !== null) {
          window.clearTimeout(existing.resetTimer);
          resetTimers.delete(existing.resetTimer);
          existing.resetTimer = null;
        }
        return existing;
      }
      if (existing) {
        if (existing.resetTimer !== null) {
          window.clearTimeout(existing.resetTimer);
          resetTimers.delete(existing.resetTimer);
        }
        existing.animatable.revert();
        el.style.removeProperty('transform');
      }
      const animatable =
        kind === 'tilt'
          ? createAnimatable(el, {
              rotateX: { duration: 520, ease: 'out(3)' },
              rotateY: { duration: 520, ease: 'out(3)' },
              y: { duration: 520, ease: 'out(3)' },
              scale: { duration: 520, ease: 'out(3)' },
            })
          : createAnimatable(el, {
              x: { duration: 320, ease: 'out(3)' },
              y: { duration: 320, ease: 'out(3)' },
            });
      const controller: MotionController = { kind, animatable, resetTimer: null };
      controllers.set(el, controller);
      return controller;
    };

    const resetTilt = (el: HTMLElement) => {
      const controller = controllers.get(el);
      if (!controller || controller.kind !== 'tilt') return;
      controller.animatable.rotateX(0);
      controller.animatable.rotateY(0);
      controller.animatable.y(0);
      controller.animatable.scale(1);
      el.style.removeProperty('--spot-x');
      el.style.removeProperty('--spot-y');
      el.classList.remove('is-tilting');
      scheduleRevert(el, controller, 580);
    };

    const resetMagnetic = (el: HTMLElement) => {
      const controller = controllers.get(el);
      if (!controller || controller.kind !== 'magnetic') return;
      controller.animatable.x(0);
      controller.animatable.y(0);
      scheduleRevert(el, controller, 340);
    };

    let activeTilt: HTMLElement | null = null;
    let activeMagnetic: HTMLElement | null = null;

    const onPointerMove = (event: PointerEvent) => {
      if (event.pointerType === 'touch') return;
      const target = event.target instanceof Element ? event.target : null;

      const tiltEl = target?.closest<HTMLElement>('[data-tilt]') ?? null;
      if (activeTilt && activeTilt !== tiltEl) {
        resetTilt(activeTilt);
        activeTilt = null;
      }
      if (tiltEl) {
        activeTilt = tiltEl;
        const rect = tiltEl.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          const px = Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width));
          const py = Math.min(1, Math.max(0, (event.clientY - rect.top) / rect.height));
          const controller = getController(tiltEl, 'tilt');
          if (controller.kind === 'tilt') {
            controller.animatable.rotateX((0.5 - py) * 8);
            controller.animatable.rotateY((px - 0.5) * 10);
            controller.animatable.y(-4);
            controller.animatable.scale(1.012);
          }
          tiltEl.style.setProperty('--spot-x', `${(px * 100).toFixed(1)}%`);
          tiltEl.style.setProperty('--spot-y', `${(py * 100).toFixed(1)}%`);
          tiltEl.classList.add('is-tilting');
        }
      }

      const magneticEl = target?.closest<HTMLElement>('[data-magnetic]') ?? null;
      if (activeMagnetic && activeMagnetic !== magneticEl) {
        resetMagnetic(activeMagnetic);
        activeMagnetic = null;
      }
      if (magneticEl && !magneticEl.hasAttribute('disabled')) {
        activeMagnetic = magneticEl;
        const rect = magneticEl.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          const nx = (event.clientX - (rect.left + rect.width / 2)) / (rect.width / 2);
          const ny = (event.clientY - (rect.top + rect.height / 2)) / (rect.height / 2);
          const controller = getController(magneticEl, 'magnetic');
          if (controller.kind === 'magnetic') {
            controller.animatable.x(Math.max(-1, Math.min(1, nx)) * 7);
            controller.animatable.y(Math.max(-1, Math.min(1, ny)) * 4);
          }
        }
      }
    };

    const onPointerOut = (event: PointerEvent) => {
      if (activeTilt) {
        const related = event.relatedTarget instanceof Node ? event.relatedTarget : null;
        if (!related || !activeTilt.contains(related)) {
          resetTilt(activeTilt);
          activeTilt = null;
        }
      }
      if (activeMagnetic) {
        const related = event.relatedTarget instanceof Node ? event.relatedTarget : null;
        if (!related || !activeMagnetic.contains(related)) {
          resetMagnetic(activeMagnetic);
          activeMagnetic = null;
        }
      }
    };

    const onLeaveWindow = () => {
      if (activeTilt) resetTilt(activeTilt);
      if (activeMagnetic) resetMagnetic(activeMagnetic);
      activeTilt = null;
      activeMagnetic = null;
    };

    document.addEventListener('pointermove', onPointerMove, { passive: true });
    document.addEventListener('pointerout', onPointerOut, { passive: true });
    window.addEventListener('blur', onLeaveWindow);

    return () => {
      document.removeEventListener('pointermove', onPointerMove);
      document.removeEventListener('pointerout', onPointerOut);
      window.removeEventListener('blur', onLeaveWindow);
      for (const timer of resetTimers) window.clearTimeout(timer);
      resetTimers.clear();
      for (const [el, controller] of controllers) {
        controller.animatable.revert();
        el.style.removeProperty('transform');
        el.style.removeProperty('--spot-x');
        el.style.removeProperty('--spot-y');
        el.classList.remove('is-tilting');
      }
      controllers.clear();
    };
  }, [routeKey]);
}
