/**
 * Checks (lazy chunk)
 *
 * The schema validators, step moves and submit. Loaded through `lazy.ts` on the first focus or press.
 */

/**
 * Internal Dependencies
 */
import { announce, focusTarget, msg } from './dom';
import { goTo, nextUnit, shown, unitShells } from './nav';
import { submitForm } from './submit';
import type { FormState } from './types';
import { showSummary, validateShells } from './validate';

export { submitForm } from './submit';
export { validateShell } from './validate';

/** Validates the current unit and moves on (or submits at the end). */
export function advance(state: FormState): void {
  const shells = unitShells(state, state.current).filter((s) => shown(state, s));
  const issues = validateShells(state, shells);
  // two or more on a page: the summary lists them and takes focus; one: straight to the field
  const box = showSummary(state, issues.length > 1 && !state.conversational ? issues : []);
  if (issues.length) {
    (box ?? focusTarget(issues[0]?.shell as HTMLElement))?.focus();
    // one issue: its field takes focus and reads its own error, so no count line ("1 answers need a fix")
    if (!box && issues.length > 1) announce(state, msg(state, 'errorCount', { count: issues.length }));
    return;
  }
  const n = nextUnit(state);
  if (n === null) void submitForm(state);
  else goTo(state, n);
}
