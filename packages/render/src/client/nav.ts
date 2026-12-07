/**
 * Steps and Pages
 *
 * One sequence model for both modes: a unit is a page (classic) or one question (conversational).
 * Jump rules pick the next unit; Back walks the visited path.
 */

/**
 * Internal Dependencies
 */
import { announce, focusTarget, idOf, msg } from './dom';
import { getClientRegistry } from './registry';
import type { FormState } from './types';

/** True when the form steps through units (pages or questions). */
export function isPaged(state: FormState): boolean {
  return state.conversational || state.pages.length > 1;
}

/** Number of units. */
export function unitCount(state: FormState): number {
  return state.conversational ? state.shells.length : state.pages.length;
}

/** Shells of one unit. */
export function unitShells(state: FormState, i: number): HTMLElement[] {
  if (state.conversational) return state.shells[i] ? [state.shells[i]] : [];
  const page = state.pages[i];
  return page ? state.shells.filter((s) => page.contains(s)) : [];
}

/** True when logic shows the shell. */
export function shown(state: FormState, shell: HTMLElement): boolean {
  return state.logic.visible.has(idOf(shell));
}

/** True when a unit has at least one shown shell. */
function unitShown(state: FormState, i: number): boolean {
  return unitShells(state, i).some((s) => shown(state, s));
}

/** Index of the unit holding a field id, or -1. */
function unitOfField(state: FormState, id: string): number {
  for (let i = 0; i < unitCount(state); i += 1) if (unitShells(state, i).some((s) => idOf(s) === id)) return i;
  return -1;
}

/** Next unit index after the current one (jumps and early ends first), or null when the form ends here. */
export function nextUnit(state: FormState): number | null {
  let jump: string | undefined;
  for (const s of unitShells(state, state.current)) {
    if (!shown(state, s)) continue;
    if (idOf(s) === state.logic.endsAfter) return null;
    jump = state.logic.jumps.get(idOf(s)) ?? jump;
  }
  if (jump === 'end') return null;
  if (jump) {
    const target = unitOfField(state, jump);
    if (target > state.current && unitShown(state, target)) return target;
  }
  for (let i = state.current + 1; i < unitCount(state); i += 1) if (unitShown(state, i)) return i;
  return null;
}

/** Shown shells on the visited path (what gets validated and sent). */
export function pathShells(state: FormState): HTMLElement[] {
  if (!isPaged(state)) return state.shells.filter((s) => shown(state, s));
  const units = [...state.history, state.current];
  return units.flatMap((i) => unitShells(state, i)).filter((s) => shown(state, s));
}

/** Position on the visited path and the total still ahead (for progress); never counts back or skips ahead. */
function position(state: FormState): [number, number] {
  const n = state.history.length + 1;
  let ahead = 0;
  for (let i = state.current + 1; i < unitCount(state); i += 1) if (unitShown(state, i)) ahead += 1;
  return [n, n + ahead];
}

/** Updates the progress bar and returns the "n of total" text. */
function updateProgress(state: FormState): string {
  const [n, total] = position(state);
  const text = msg(state, state.conversational ? 'questionOf' : 'pageOf', { n, total });
  const box = state.form.querySelector<HTMLElement>('[data-emf-progress]');
  if (!box) return text;
  box.hidden = !isPaged(state) || state.cfg.def.display.progress === 'none';
  // a page shows where you are (page 1 of 2 = half); a question shows what is answered
  const pct = Math.round(((state.conversational ? n - 1 : n) / total) * 100);
  const track = box.querySelector<HTMLElement>('[role=progressbar]');
  track?.setAttribute('aria-valuenow', String(pct));
  track?.style.setProperty('--emf-progress', String(pct / 100));
  const label = box.querySelector<HTMLElement>('[data-emf-progress-text]');
  if (label) label.textContent = state.cfg.def.display.progress === 'steps' ? text : '';
  return text;
}

/** Shows the current unit, sets the buttons and the progress. */
export function renderView(state: FormState): string {
  const paged = isPaged(state);
  const current = unitShells(state, state.current);
  for (const s of state.shells) s.hidden = !shown(state, s) || (state.conversational && !current.includes(s));
  state.pages.forEach((p, i) => {
    p.hidden = !state.conversational && paged && i !== state.current;
  });
  const q = <T extends HTMLElement>(sel: string): T | null => state.form.querySelector<T>(sel);
  const back = q('[data-emf-back]');
  const next = q('[data-emf-next]');
  const submit = q('[data-emf-submit]');
  const last = nextUnit(state) === null;
  if (back) back.hidden = !paged || state.history.length === 0;
  if (next) {
    next.hidden = !paged || last;
    const statement = state.conversational ? current[0]?.dataset.button : undefined;
    const label = statement ?? next.dataset.label ?? next.textContent;
    // rewriting an unchanged label replaces its node mid-click; Safari then drops the click
    if (next.textContent !== label) next.textContent = label;
  }
  if (submit) submit.hidden = paged && !last;
  return updateProgress(state);
}

/** Moves focus into the current unit. */
export function focusUnit(state: FormState): void {
  const shells = unitShells(state, state.current).filter((s) => shown(state, s));
  const first = shells[0];
  if (!first) return;
  if (state.hooks.focus) {
    state.hooks.focus(first);
    return;
  }
  const title = state.pages[state.current]?.querySelector<HTMLElement>('.emf-page__title');
  const target = title && isPaged(state) ? title : focusTarget(first);
  if (target === title) title?.setAttribute('tabindex', '-1');
  // Firefox cannot focus an element un-hidden in the same frame until layout runs
  void target?.offsetWidth;
  target?.focus();
}

/** Ids of the shown questions of the current unit. */
export function shownIds(state: FormState): string[] {
  return unitShells(state, state.current)
    .filter((s) => shown(state, s))
    .map(idOf);
}

/** Goes to a unit (records the path unless going back) and announces it. */
export function goTo(state: FormState, index: number, record = true): void {
  if (index === state.current) return;
  if (record) state.history.push(state.current);
  state.current = index;
  announce(state, renderView(state));
  focusUnit(state);
  state.hooks.afterStep?.();
  const shell = unitShells(state, index)[0];
  getClientRegistry().emit('step', {
    form: state.cfg.form,
    index,
    field: shell ? idOf(shell) : null,
    el: state.form,
    fields: shownIds(state),
  });
}

/** Goes back one unit on the visited path. */
export function goBack(state: FormState): void {
  const prev = state.history.pop();
  if (prev !== undefined) goTo(state, prev, false);
}
