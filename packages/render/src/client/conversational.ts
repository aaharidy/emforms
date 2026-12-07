/**
 * Conversational Mode (dynamic chunk)
 *
 * One question per screen. With a mouse or trackpad focus goes into the answer box of text questions (so typing and
 * Enter work at once) and to the heading of choice questions; on touch it goes to the heading, so no keyboard pops
 * up. Enter moves on, arrows step from the heading or the buttons, A-Z / Y-N / 0-9 pick options only while focus is
 * inside that question's group. A single answer picked by pointer or key moves on by itself.
 */

/**
 * Internal Dependencies
 */
import { OTHER_VALUE } from '../shared/protocol';
import { focusTarget, shellOf } from './dom';
import { next } from './handlers';
import { focusUnit, goBack, unitShells } from './nav';
import type { FormState } from './types';

/** Delay before a single answer moves on (long enough to see the pick). */
const AUTO_ADVANCE_MS = 450;

/** True when the media query matches (false where `matchMedia` is missing). */
function media(query: string): boolean {
  return typeof matchMedia === 'function' && matchMedia(query).matches;
}

/** Text-like control to type into, or null for groups and statements. */
function typingTarget(shell: HTMLElement): HTMLElement | null {
  if (shell.matches('fieldset.emf-group, .emf-statement')) return null;
  return shell.querySelector<HTMLElement>('input:not([type=hidden]):not([type=file]), textarea, select');
}

/** Moves focus into a newly shown question: its answer box (fine pointer, text) or its heading. */
function focusStep(shell: HTMLElement): void {
  const box = media('(pointer: fine)') ? typingTarget(shell) : null;
  const heading = shell.querySelector<HTMLElement>('.emf-label');
  const target = box ?? heading ?? focusTarget(shell);
  if (!target) return;
  if (target === heading) heading.tabIndex = -1;
  // Firefox cannot focus an element un-hidden in the same frame until layout runs
  void target.offsetWidth;
  target.focus({ preventScroll: true });
}

/** Numbers the current question by its place on the path, the same n as "Question n of total". */
function renumber(state: FormState): void {
  const num = unitShells(state, state.current)[0]?.querySelector('.emf-qnum');
  if (num) num.textContent = String(state.history.length + 1);
}

/** Plays the step entrance (CSS turns it off under reduced motion). */
function animate(state: FormState): void {
  const shell = unitShells(state, state.current)[0];
  if (!shell) return;
  shell.classList.remove('emf-enter');
  void shell.offsetWidth;
  shell.classList.add('emf-enter');
}

/** True for keys that should go to a text control. */
function isTyping(e: KeyboardEvent): boolean {
  return e.key.length === 1 && e.key !== ' ';
}

/** Last digit key on a 0-10 scale and when it came ("1" then "0" picks 10). */
let lastDigit = { key: '', at: 0 };

/** Picks an option by its shortcut key; returns true when one was picked. */
function pickByKey(state: FormState, shell: HTMLElement, e: KeyboardEvent): boolean {
  let key = e.key.length === 1 ? e.key.toUpperCase() : '';
  const now = Date.now();
  if (key === '0' && lastDigit.key === '1' && now - lastDigit.at < 800 && shell.querySelector('[value="10"]'))
    key = '10';
  lastDigit = { key, at: now };
  const selector = key === '10' ? 'input[value="10"]' : `.emf-option[data-key="${key}"] input`;
  const option = key ? shell.querySelector<HTMLInputElement>(selector) : null;
  if (!option) return false;
  e.preventDefault();
  state.picked = true;
  option.click();
  option.focus();
  return true;
}

/** Keyboard model of conversational mode; `target` stands in for `e.target` on page-level keys. */
function onKey(state: FormState, e: KeyboardEvent, target = e.target as HTMLElement): void {
  state.picked = false;
  if (e.defaultPrevented || e.isComposing || e.altKey || e.ctrlKey || e.metaKey) return;
  const shell = shellOf(target);
  const current = unitShells(state, state.current)[0];
  const tag = target.tagName;
  if (e.key === 'Enter') {
    if (tag === 'BUTTON' || tag === 'A' || e.shiftKey || (target as HTMLInputElement).type === 'file') return;
    e.preventDefault();
    next(state);
    return;
  }
  const heading = target.classList.contains('emf-label');
  const onNav = target.closest('.emf-nav') !== null;
  if ((heading && shell === current) || onNav) {
    const down = e.key === 'ArrowDown' || e.key === 'PageDown';
    const up = e.key === 'ArrowUp' || e.key === 'PageUp';
    if (down || up) {
      e.preventDefault();
      if (down) next(state);
      else goBack(state);
      return;
    }
  }
  if (!shell || shell !== current) return;
  const group = shell.matches('fieldset.emf-group');
  if (heading && !group && isTyping(e)) {
    focusTarget(shell)?.focus();
    return;
  }
  if (!group || (tag === 'INPUT' && (target as HTMLInputElement).type === 'text')) return;
  pickByKey(state, shell, e);
}

/** Keys pressed with nothing focused on a standalone page go to the current question. */
function onPageKey(state: FormState, e: KeyboardEvent): void {
  const active = (state.form.ownerDocument.activeElement ?? null) as HTMLElement | null;
  if (active && active !== state.form.ownerDocument.body) return;
  const shell = unitShells(state, state.current)[0];
  if (!shell || state.form.classList.contains('emf--done')) return;
  if (e.key !== 'Enter' && !isTyping(e)) return;
  focusStep(shell);
  const heading = shell.querySelector<HTMLElement>('.emf-label');
  if (e.key === 'Enter' || shell.matches('fieldset.emf-group')) onKey(state, e, heading ?? shell);
}

/** After a single answer picked by pointer or key, moves on unless the visitor changes it or reduced motion is on. */
function onPicked(state: FormState, e: Event): void {
  const input = e.target as HTMLInputElement;
  const picked = state.picked;
  state.picked = false;
  if (!picked || input.type !== 'radio' || input.value === OTHER_VALUE) return;
  if (!media('(prefers-reduced-motion: no-preference)')) return;
  const shell = shellOf(input);
  const at = state.current;
  if (!shell || shell !== unitShells(state, at)[0]) return;
  setTimeout(() => {
    if (state.current === at && input.checked && !state.sending) next(state);
  }, AUTO_ADVANCE_MS);
}

/** Turns on conversational behaviour for one started form. */
export function setupConversational(state: FormState): void {
  const { form } = state;
  for (const label of form.querySelectorAll<HTMLElement>('.emf-option[data-key]')) {
    label.querySelector('input')?.setAttribute('aria-keyshortcuts', label.dataset.key ?? '');
  }
  for (const box of form.querySelectorAll('input:not([type=hidden]):not([type=file])')) {
    box.setAttribute('enterkeyhint', 'next');
  }
  const touch = media('(pointer: coarse)');
  const hint = form.querySelector<HTMLElement>('[data-emf-hint]');
  if (hint) hint.hidden = touch;
  state.hooks.focus = focusStep;
  state.hooks.afterStep = () => {
    renumber(state);
    animate(state);
  };
  renumber(state);
  form.addEventListener('keydown', (e) => onKey(state, e));
  form.addEventListener('pointerdown', (e) => {
    state.picked = (e.target as Element).closest('.emf-option') !== null;
  });
  form.addEventListener('change', (e) => onPicked(state, e));
  form.classList.add('emf-conv-ready');
  // On its own page the form is the page: start in the first question and take page-level keys.
  if (!form.closest('[data-emf-standalone]') || state.opts.preview) return;
  form.ownerDocument.addEventListener('keydown', (e) => onPageKey(state, e));
  const summary = form.querySelector('[data-emf-summary]:not([hidden])');
  if (!touch && !summary) focusUnit(state);
}
