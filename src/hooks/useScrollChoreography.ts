import { useEffect, type RefObject } from 'react';
import {
  animate,
  createDrawable,
  splitText,
  stagger,
  type DrawableSVGGeometry,
  type JSAnimation,
  type TextSplitter,
} from 'animejs';
import { prefersReducedMotion } from '../lib/motion';

type ChoreoKind = 'reveal' | 'split' | 'path';

interface ChoreoEntry {
  el: HTMLElement;
  kind: ChoreoKind;
  group: string | null;
  splitter?: TextSplitter;
  drawable?: DrawableSVGGeometry;
  animations: JSAnimation[];
  revealed: boolean;
}

/**
 * Scroll-triggered choreography for long pages:
 * - [data-reveal]             fade + lift (+ optional data-reveal-group stagger)
 * - [data-split-reveal]       word-by-word 3D headline reveal via anime.js splitText
 * - [data-draw-path] (path)   SVG line drawing via anime.js createDrawable
 * Elements added later (e.g. async quiz cards) are picked up automatically.
 * Everything is skipped under prefers-reduced-motion.
 */
export function useScrollChoreography(rootRef: RefObject<HTMLElement | null>): void {
  useEffect(() => {
    const root = rootRef.current;
    if (!root || prefersReducedMotion()) return;

    const entries: ChoreoEntry[] = [];
    const byElement = new Map<Element, ChoreoEntry>();
    let observer: IntersectionObserver | null = null;
    let mutationObserver: MutationObserver | null = null;
    let disposed = false;

    const clearRevealStyles = (el: HTMLElement) => {
      el.style.removeProperty('opacity');
      el.style.removeProperty('transform');
      el.style.removeProperty('transform-origin');
    };

    const prepare = (el: HTMLElement) => {
      if (disposed || byElement.has(el)) return;
      let kind: ChoreoKind = 'reveal';
      if (el.matches('[data-split-reveal]')) kind = 'split';
      else if (el.matches('[data-draw-path]')) kind = 'path';

      const entry: ChoreoEntry = {
        el,
        kind,
        group: el.dataset.revealGroup ?? null,
        animations: [],
        revealed: false,
      };

      if (kind === 'split') {
        const splitter = splitText(el, {
          words: { class: 'split-word' },
          accessible: true,
        });
        entry.splitter = splitter;
        const words = splitter.words as HTMLElement[];
        for (const word of words) {
          word.style.opacity = '0';
          word.style.transform = 'translateY(24px) rotateX(-70deg)';
          word.style.transformOrigin = '50% 100%';
        }
      } else if (kind === 'path') {
        try {
          const [drawable] = createDrawable(el, 0, 0);
          entry.drawable = drawable;
        } catch {
          return;
        }
      } else {
        el.style.opacity = '0';
        el.style.transform = 'translate3d(0, 26px, 0) scale(0.985)';
      }

      byElement.set(el, entry);
      entries.push(entry);
      observer?.observe(el);
    };

    const revealEntry = (entry: ChoreoEntry, delay: number, index: number): void => {
      if (entry.revealed) return;
      entry.revealed = true;

      if (entry.kind === 'split' && entry.splitter) {
        const words = entry.splitter.words as HTMLElement[];
        const animation = animate(words, {
          opacity: [0, 1],
          translateY: [24, 0],
          rotateX: [-70, 0],
          duration: 820,
          delay: stagger(46, { start: delay + index * 55 }),
          ease: 'outExpo',
          onComplete: () => {
            for (const word of words) {
              word.style.removeProperty('opacity');
              word.style.removeProperty('transform');
              word.style.removeProperty('transform-origin');
            }
            entry.el.classList.add('is-revealed');
          },
        });
        entry.animations.push(animation);
        return;
      }

      if (entry.kind === 'path' && entry.drawable) {
        const animation = animate(entry.drawable, {
          draw: '0 1',
          duration: 1600,
          delay: delay + index * 80,
          ease: 'inOutQuad',
          onComplete: () => entry.el.classList.add('is-revealed'),
        });
        entry.animations.push(animation);
        return;
      }

      const animation = animate(entry.el, {
        opacity: [0, 1],
        translateY: [26, 0],
        scale: [0.985, 1],
        duration: 720,
        delay: delay + index * 65,
        ease: 'outExpo',
        onComplete: () => {
          clearRevealStyles(entry.el);
          entry.el.classList.add('is-revealed');
        },
      });
      entry.animations.push(animation);
    };

    const revealBatch = (elements: HTMLElement[]) => {
      const pending = elements
        .map((el) => byElement.get(el))
        .filter((entry): entry is ChoreoEntry => Boolean(entry && !entry.revealed));
      if (pending.length === 0) return;

      // Group stagger: elements sharing data-reveal-group animate in DOM order.
      const groupIndex = new Map<string, number>();
      const sorted = pending.sort((a, b) =>
        a.el.compareDocumentPosition(b.el) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1,
      );
      for (const entry of sorted) {
        const explicitDelay = Number(entry.el.dataset.revealDelay ?? 0) || 0;
        if (entry.group) {
          const next = groupIndex.get(entry.group) ?? 0;
          groupIndex.set(entry.group, next + 1);
          revealEntry(entry, explicitDelay, next);
        } else {
          revealEntry(entry, explicitDelay, 0);
        }
      }
    };

    const collect = (scope: ParentNode) => {
      const candidates = Array.from(
        scope.querySelectorAll<HTMLElement>('[data-reveal], [data-split-reveal], [data-draw-path]'),
      );
      for (const el of candidates) prepare(el);
    };

    observer = new IntersectionObserver(
      (ioEntries) => {
        const visible: HTMLElement[] = [];
        for (const ioEntry of ioEntries) {
          if (!ioEntry.isIntersecting) continue;
          visible.push(ioEntry.target as HTMLElement);
          observer?.unobserve(ioEntry.target);
        }
        revealBatch(visible);
      },
      { threshold: 0.12, rootMargin: '0px 0px -7% 0px' },
    );

    if (root.matches('[data-reveal], [data-split-reveal], [data-draw-path]')) {
      prepare(root);
    }
    collect(root);

    mutationObserver = new MutationObserver((mutations) => {
      for (const mutation of mutations) {
        for (const node of mutation.addedNodes) {
          if (!(node instanceof HTMLElement) && !(node instanceof SVGElement)) continue;
          if (node instanceof HTMLElement && node.matches('[data-reveal], [data-split-reveal], [data-draw-path]')) {
            prepare(node);
          }
          if (node instanceof HTMLElement || node instanceof SVGElement) collect(node);
        }
      }
    });
    mutationObserver.observe(root, { childList: true, subtree: true });

    return () => {
      disposed = true;
      observer?.disconnect();
      mutationObserver?.disconnect();
      for (const entry of entries) {
        for (const animation of entry.animations) {
          if (animation && !animation.completed) animation.revert();
        }
        if (entry.splitter) {
          entry.splitter.revert();
        } else if (entry.kind === 'reveal') {
          clearRevealStyles(entry.el);
        }
      }
    };
  }, [rootRef]);
}
