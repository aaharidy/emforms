/**
 * Focus Helpers
 */

/** Id of the newest rescueFocus call. */
let rescueId = 0;

/**
 * After a removal, focuses `fallback` when the focused control went away with it (WCAG 2.4.3). Watches ~1 s: a
 * closing dialog hands focus back to its (removed) trigger only after its exit animation, later in WebKit.
 */
export function rescueFocus(fallback: () => HTMLElement | null | undefined, frames = 60): void {
  // a newer removal owns the rescue, so two watchers never fight over focus
  const id = ++rescueId;
  /** One check. */
  const step = (left: number): void => {
    if (id !== rescueId) return;
    const active = document.activeElement;
    if (!active || active === document.body || !active.isConnected) fallback()?.focus();
    if (left > 0) requestAnimationFrame(() => step(left - 1));
  };
  requestAnimationFrame(() => step(frames));
}

/** Focuses what `find` returns once it exists and no dialog is open (dialogs restore focus first); gives up after ~3 s. */
export function focusWhenReady(find: () => HTMLElement | null | undefined, frames = 180): void {
  /** One polling step. */
  const step = (left: number): void => {
    const el = document.querySelector('[role="dialog"], [role="alertdialog"]') ? null : find();
    if (el) el.focus();
    else if (left > 0) requestAnimationFrame(() => step(left - 1));
  };
  requestAnimationFrame(() => step(frames));
}

/**
 * Moves focus to what `find` returns once it exists, then for about `frames` frames puts it back whenever it falls
 * to the page (the toast that held it closed, or the row re-rendered). Used after Undo, publish and trash.
 */
export function holdFocus(find: () => HTMLElement | null | undefined, frames = 90): void {
  let placed = false;
  /** One step. */
  const step = (left: number): void => {
    const active = document.activeElement;
    const lost = !active || active === document.body || !active.isConnected;
    if (!placed || lost) {
      const el = find();
      if (el) {
        el.focus();
        placed = true;
      }
    }
    if (left > 0) requestAnimationFrame(() => step(left - 1));
  };
  requestAnimationFrame(() => step(frames));
}
