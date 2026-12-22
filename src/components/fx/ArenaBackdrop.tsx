import { useEffect, useRef } from 'react';
import { prefersReducedMotion } from '../../lib/motion';

/**
 * Fixed, GPU-friendly ambient layer behind every page: drifting aurora blobs,
 * a faint perspective grid, twinkling stars and a cursor-tracking spotlight.
 * Purely decorative and skipped under prefers-reduced-motion / coarse pointers.
 */
export function ArenaBackdrop() {
  const cursorRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const cursor = cursorRef.current;
    if (!cursor || prefersReducedMotion()) return;
    const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)');
    if (!finePointer.matches) return;

    let targetX = window.innerWidth * 0.5;
    let targetY = window.innerHeight * 0.35;
    let currentX = targetX;
    let currentY = targetY;
    let raf = 0;
    let visible = false;

    const onPointerMove = (event: PointerEvent) => {
      targetX = event.clientX;
      targetY = event.clientY;
      if (!visible) {
        visible = true;
        cursor.style.opacity = '1';
      }
    };
    const onPointerLeave = () => {
      visible = false;
      cursor.style.opacity = '0';
    };

    const tick = () => {
      currentX += (targetX - currentX) * 0.12;
      currentY += (targetY - currentY) * 0.12;
      cursor.style.transform = `translate3d(${currentX - 320}px, ${currentY - 320}px, 0)`;
      document.documentElement.style.setProperty('--pointer-x', `${(targetX / window.innerWidth).toFixed(4)}`);
      document.documentElement.style.setProperty('--pointer-y', `${(targetY / window.innerHeight).toFixed(4)}`);
      raf = window.requestAnimationFrame(tick);
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    document.documentElement.addEventListener('pointerleave', onPointerLeave);
    window.addEventListener('blur', onPointerLeave);
    raf = window.requestAnimationFrame(tick);

    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener('pointermove', onPointerMove);
      document.documentElement.removeEventListener('pointerleave', onPointerLeave);
      window.removeEventListener('blur', onPointerLeave);
      cursor.style.opacity = '';
      cursor.style.transform = '';
      document.documentElement.style.removeProperty('--pointer-x');
      document.documentElement.style.removeProperty('--pointer-y');
    };
  }, []);

  return (
    <div className="arena-backdrop" aria-hidden="true">
      <div className="arena-backdrop__stars" />
      <div className="arena-backdrop__aurora arena-backdrop__aurora--one" />
      <div className="arena-backdrop__aurora arena-backdrop__aurora--two" />
      <div className="arena-backdrop__aurora arena-backdrop__aurora--three" />
      <div className="arena-backdrop__grid" />
      <div className="arena-backdrop__vignette" />
      <div ref={cursorRef} className="arena-backdrop__cursor" />
    </div>
  );
}
