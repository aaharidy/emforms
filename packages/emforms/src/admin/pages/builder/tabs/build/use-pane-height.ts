/**
 * usePaneHeight
 *
 * Height that lets the three builder panes fill the admin's scroll area, so each pane scrolls on its own.
 */

/**
 * External Dependencies
 */
import { type RefObject, useLayoutEffect, useRef, useState } from 'react';

/** Smallest pane height; shorter windows scroll the page instead. */
export const MIN_PANE_HEIGHT = 480;

/** Space kept under the panes (the admin's bottom padding). */
const BOTTOM_GAP = 24;

/** Measured height of the pane grid. */
export interface PaneHeight {
  /** Ref for the grid element. */
  ref: RefObject<HTMLDivElement | null>;
  /** Pixel height, or null when panes flow with the page. */
  height: number | null;
}

/** Fits the grid between its top and the bottom of the admin scroll area (`main`). */
export function usePaneHeight(enabled: boolean): PaneHeight {
  const ref = useRef<HTMLDivElement>(null);
  const [height, setHeight] = useState<number | null>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!enabled || !el) {
      setHeight(null);
      return;
    }
    /** Recomputes from the scroll area's box (independent of the current scroll). */
    const measure = (): void => {
      const area = el.closest('main') ?? document.documentElement;
      const box =
        area === document.documentElement ? { top: 0, bottom: window.innerHeight } : area.getBoundingClientRect();
      const top = el.getBoundingClientRect().top - box.top + area.scrollTop;
      const visible = area === document.documentElement ? window.innerHeight : area.clientHeight;
      const next = Math.max(MIN_PANE_HEIGHT, Math.floor(visible - top - BOTTOM_GAP));
      setHeight((prev) => (prev === next ? prev : next));
    };
    measure();
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
    ro?.observe(document.documentElement);
    window.addEventListener('resize', measure);
    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [enabled]);
  return { ref, height };
}
