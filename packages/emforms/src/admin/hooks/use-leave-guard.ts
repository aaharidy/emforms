/**
 * Leave Guard
 *
 * Stops in-app links and page unloads while a page has unsaved changes. EmDash does not export its router's
 * blocker to plugins, so link clicks are caught in the capture phase and replayed when the user chooses to leave.
 */

/**
 * External Dependencies
 */
import { useCallback, useEffect, useRef, useState } from 'react';

/** What the page shows while a leave is held. */
export interface LeaveGuardState {
  /** A leave is waiting for the user's choice. */
  pending: boolean;
  /** Cancels the leave. */
  stay: () => void;
  /** Goes to the held link. */
  leave: () => void;
}

/** True when the click opens a new tab or downloads (never held). */
function isSpecialClick(e: MouseEvent, a: HTMLAnchorElement): boolean {
  return (
    e.button !== 0 ||
    e.metaKey ||
    e.ctrlKey ||
    e.shiftKey ||
    e.altKey ||
    a.target === '_blank' ||
    a.hasAttribute('download')
  );
}

/** True when the link leaves the current page (another path, or another site). */
export function leavesPage(href: string, here: Location = window.location): boolean {
  const url = new URL(href, here.href);
  return url.origin !== here.origin || url.pathname !== here.pathname;
}

/** Holds leaving while `dirty` is true. */
export function useLeaveGuard(dirty: boolean): LeaveGuardState {
  const [held, setHeld] = useState<HTMLAnchorElement | null>(null);
  const bypass = useRef(false);
  useEffect(() => {
    if (!dirty) return;
    /** Holds a link click that leaves the page. */
    const onClick = (e: MouseEvent): void => {
      if (bypass.current) return;
      const a = (e.target as Element | null)?.closest?.('a[href]') as HTMLAnchorElement | null;
      if (!a || isSpecialClick(e, a) || !leavesPage(a.href)) return;
      e.preventDefault();
      e.stopPropagation();
      setHeld(a);
    };
    /** Asks the browser to confirm a reload or tab close. */
    const onUnload = (e: BeforeUnloadEvent): void => {
      e.preventDefault();
    };
    document.addEventListener('click', onClick, true);
    window.addEventListener('beforeunload', onUnload);
    return () => {
      document.removeEventListener('click', onClick, true);
      window.removeEventListener('beforeunload', onUnload);
    };
  }, [dirty]);
  const stay = useCallback(() => setHeld(null), []);
  const leave = useCallback(() => {
    const a = held;
    setHeld(null);
    if (!a) return;
    bypass.current = true;
    try {
      if (a.isConnected) a.click();
      else window.location.assign(a.href);
    } finally {
      bypass.current = false;
    }
  }, [held]);
  return { pending: held !== null, stay, leave };
}
