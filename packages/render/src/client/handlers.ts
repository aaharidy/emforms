/**
 * Delegated Events
 *
 * One set of listeners per root (document or shadow root) for every form under it.
 */

/**
 * Internal Dependencies
 */
import { FORM_FIELDS, OTHER_VALUE } from '../shared/protocol';
import { ensureToken } from './api';
import { states } from './boot';
import { focusTarget, idOf, shellOf } from './dom';
import { track } from './events';
import { goBack, goTo, isPaged, nextUnit, unitCount, unitShells } from './nav';
import { preloadChecks, queueAction, withChecks } from './lazy';
import { syncLogic } from './sync';
import type { FormState, RuntimeRoot } from './types';

/** State of the form that owns an event target. */
function stateOf(target: EventTarget | null): FormState | undefined {
  const form = (target as Element | null)?.closest?.<HTMLFormElement>('form[data-emf]');
  return form ? states.get(form) : undefined;
}

/** Without the checks chunk (offline): the plain POST, so the server checks it like a no-JS submit. */
function postPlain(state: FormState): void {
  if (!state.opts.preview) HTMLFormElement.prototype.submit.call(state.form);
}

/** Validates the current unit and moves on (or submits at the end). */
export function next(state: FormState): void {
  queueAction(
    state,
    (m) => m.advance(state),
    () => {
      const n = nextUnit(state);
      if (n === null) postPlain(state);
      else goTo(state, n);
    },
  );
}

/** Validates and sends the form. */
export function submit(state: FormState): void {
  queueAction(
    state,
    (m) => void m.submitForm(state),
    () => postPlain(state),
  );
}

/** First interaction: `start` beacon and the fresh token. */
function markStarted(state: FormState): void {
  if (state.started) return;
  state.started = true;
  track(state, 'start');
  void ensureToken(state);
}

/** Input and change: logic, live error clearing, file picks, "Other" text. */
function onInput(e: Event): void {
  const state = stateOf(e.target);
  const el = e.target as HTMLInputElement;
  if (!state) return;
  markStarted(state);
  const picked = e.type === 'change' && el.type === 'file';
  if (picked) void import('./uploads').then((m) => m.onFilesPicked(state, el));
  if (el.name?.startsWith(FORM_FIELDS.other) && el.value) {
    const radio = state.form.querySelector<HTMLInputElement>(
      `[name="${el.name.slice(FORM_FIELDS.other.length)}"][value="${OTHER_VALUE}"]`,
    );
    if (radio && !radio.checked) radio.checked = true;
  }
  syncLogic(state);
  const shell = shellOf(el);
  if (!picked && shell?.classList.contains('emf-field--error')) withChecks((m) => m.validateShell(state, shell));
}

/** Leaving a field: validate it once it has a value ("reward early, punish late"). */
function onFocusOut(e: FocusEvent): void {
  const state = stateOf(e.target);
  const shell = shellOf(e.target as Element);
  if (!state || !shell || shell.contains(e.relatedTarget as Node | null)) return;
  state.touched.add(idOf(shell));
  const filled = Array.from(shell.querySelectorAll<HTMLInputElement>('input, select, textarea')).some((c) =>
    c.type === 'radio' || c.type === 'checkbox' ? c.checked : c.value !== '',
  );
  if (filled) withChecks((m) => m.validateShell(state, shell));
}

/** Clicks: summary links, Next, Back, remove-file buttons. */
function onClick(e: Event): void {
  const state = stateOf(e.target);
  const el = (e.target as Element).closest<HTMLElement>(
    '[data-emf-focus], [data-emf-next], [data-emf-back], [data-emf-remove]',
  );
  if (!state || !el) return;
  if (el.hasAttribute('data-emf-remove')) void import('./uploads').then((m) => m.onRemoveFile(state, el));
  else if (el.hasAttribute('data-emf-next')) next(state);
  else if (el.hasAttribute('data-emf-back')) goBack(state);
  else focusField(state, el, e);
}

/** Summary link: focus the field in code (works inside a shadow root, keeps the URL). */
function focusField(state: FormState, el: HTMLElement, e: Event): void {
  e.preventDefault();
  const shell = state.shells.find((s) => idOf(s) === el.dataset.emfFocus);
  if (!shell) return;
  if (isPaged(state) && !unitShells(state, state.current).includes(shell)) {
    for (let i = 0; i < unitCount(state); i += 1) if (unitShells(state, i).includes(shell)) goTo(state, i);
  }
  focusTarget(shell)?.focus();
}

/** Submit: Next on an inner unit (Enter in a text input), else send. */
function onSubmit(e: Event): void {
  const state = stateOf(e.target);
  if (!state) return;
  e.preventDefault();
  if (isPaged(state) && nextUnit(state) !== null) next(state);
  else submit(state);
}

/** First focus or press inside a form: fetch the checks chunk before it is needed. */
function onReach(e: Event): void {
  if (stateOf(e.target)) preloadChecks();
}

/** Roots that already listen. */
const listening = new WeakSet<RuntimeRoot>();

/** Adds the delegated listeners to a root once. */
export function listen(root: RuntimeRoot): void {
  if (listening.has(root)) return;
  listening.add(root);
  root.addEventListener('input', onInput);
  root.addEventListener('change', onInput);
  root.addEventListener('focusout', onFocusOut as EventListener);
  root.addEventListener('click', onClick);
  root.addEventListener('submit', onSubmit);
  root.addEventListener('focusin', onReach);
  root.addEventListener('pointerdown', onReach);
}
