/**
 * Submit
 *
 * JS path: validate the visited path, wait for uploads, POST JSON with the fresh token and idempotency key,
 * then show the ending or the errors in place (values never leave the page).
 */

/**
 * Internal Dependencies
 */
import { FORM_FIELDS, type ReplyError, type SubmitBody, type SubmitReply } from '../shared/protocol';
import { ensureToken, idemKey, postJson } from './api';
import { focusTarget, idOf, msg } from './dom';
import { showEnding } from './ending';
import { goTo, pathShells, unitCount, unitShells } from './nav';
import { getClientRegistry } from './registry';
import type { FormState } from './types';
import { errorText, type FieldIssue, setError, showSummary, validateShells } from './validate';
import { collectAnswers } from './values';

/** Waits for every upload still in flight. */
async function settleUploads(state: FormState): Promise<void> {
  await Promise.all([...state.uploads.values()].flat().flatMap((u) => (u.pending ? [u.pending] : [])));
}

/** Shows issues: field errors, the summary, the unit of the first error, and focus. */
export function reportIssues(state: FormState, issues: FieldIssue[], formTexts: string[] = []): void {
  const first = issues[0]?.shell;
  if (first && !unitShells(state, state.current).includes(first)) {
    for (let i = 0; i < unitCount(state); i += 1) if (unitShells(state, i).includes(first)) goTo(state, i);
  }
  // one question per screen: the inline error is enough, and a form-level text is one alert line, not a summary box
  if (state.conversational && formTexts.length) {
    notice(state, formTexts.join(' '));
    state.form.querySelector('[data-emf-notice]')?.setAttribute('role', 'alert');
  }
  const box = showSummary(state, state.conversational ? [] : issues, state.conversational ? [] : formTexts);
  // two or more: the summary takes focus (it lists them all); one: the field itself
  const target = first && (!box || issues.length < 2) ? focusTarget(first) : box;
  target?.focus();
}

/** Turns server errors into shown issues. */
function serverIssues(state: FormState, errors: ReplyError[]): void {
  const issues: FieldIssue[] = [];
  const formTexts: string[] = [];
  for (const e of errors) {
    const shell = e.fieldId ? state.shells.find((s) => idOf(s) === e.fieldId) : undefined;
    if (!shell) formTexts.push(msg(state, e.code));
    else {
      const text = errorText(state, shell, e.code);
      setError(shell, text);
      issues.push({ shell, text });
    }
  }
  reportIssues(state, issues, formTexts);
}

/** Shows or hides the visible notice line. */
function notice(state: FormState, text: string): void {
  const el = state.form.querySelector<HTMLElement>('[data-emf-notice]');
  if (!el) return;
  el.textContent = text;
  el.hidden = text === '';
}

/** Marks the submit button busy (kept focusable). */
function busy(state: FormState, on: boolean): void {
  state.sending = on;
  const btn = state.form.querySelector<HTMLElement>('[data-emf-submit]');
  if (on) btn?.setAttribute('aria-disabled', 'true');
  else btn?.removeAttribute('aria-disabled');
  notice(state, on ? msg(state, 'sending') : '');
}

/** Builds the JSON body from the visited path. */
async function buildBody(state: FormState, shells: HTMLElement[]): Promise<SubmitBody> {
  const ids = new Set(shells.map(idOf));
  for (const f of state.fields.values()) if (f.type === 'core/hidden' && state.logic.visible.has(f.id)) ids.add(f.id);
  const field = (name: string): string => state.form.querySelector<HTMLInputElement>(`[name="${name}"]`)?.value ?? '';
  const ext: Record<string, unknown> = {};
  getClientRegistry().emit('submit', { form: state.cfg.form, ext });
  const draft = field(FORM_FIELDS.draft);
  const turnstile = field(FORM_FIELDS.turnstile);
  return {
    token: await ensureToken(state),
    idemKey: idemKey(state),
    back: field(FORM_FIELDS.back),
    hp: field(FORM_FIELDS.honeypot),
    lang: field(FORM_FIELDS.lang),
    answers: collectAnswers(state, ids),
    ...(draft ? { draft } : {}),
    ...(turnstile ? { turnstile } : {}),
    ...(Object.keys(ext).length ? { ext } : {}),
  };
}

/** Validates and sends the form. Safe to call twice: a second call while sending is ignored. */
export async function submitForm(state: FormState): Promise<void> {
  if (state.sending) return;
  const shells = pathShells(state);
  const issues = validateShells(state, shells);
  if (issues.length) return reportIssues(state, issues);
  showSummary(state, []);
  if (state.opts.preview) {
    notice(state, msg(state, 'previewSent'));
    return;
  }
  busy(state, true);
  try {
    await settleUploads(state);
    const late = validateShells(state, shells);
    if (late.length) return reportIssues(state, late);
    const { status, data } = await postJson<SubmitReply>(state, 'submit', await buildBody(state, shells));
    if (data?.ok) {
      if (data.redirect && /^\/(?!\/)/.test(data.redirect)) location.assign(data.redirect);
      else showEnding(state, data.ending ?? state.logic.ending);
      return;
    }
    // a reject with an ending (form full or closed): show it with the clock or lock, not an error
    if (data && !data.ok && data.ending) {
      showEnding(state, data.ending);
      state.form.querySelector('[data-emf-ending-view]')?.setAttribute('data-reason', data.code ?? '');
      return;
    }
    // the form stopped taking answers and has no ending for it: the closed note replaces the form
    if (data && !data.ok && /^FORM_(CLOSED|FULL|NOT_OPEN)$/.test(data.code ?? '')) {
      const note = document.createElement('p');
      note.className = 'emf-unavailable';
      note.setAttribute('role', 'status');
      note.dataset.reason = data.code as string;
      note.tabIndex = -1;
      note.textContent = msg(state, data.code as string);
      state.form.replaceChildren(note);
      state.form.classList.add('emf--closed');
      return note.focus();
    }
    state.hooks.resetTurnstile?.();
    const errors = data && !data.ok ? data.errors : [];
    const code = data && !data.ok && data.code ? data.code : status >= 500 ? 'SERVER' : 'INVALID';
    if (code === 'FORM_CHANGED') {
      // Published again meanwhile: load the live form, keep matching answers, say why.
      const fresh = await import('./reload').then((m) => m.reloadForm(state, collectAnswers(state))).catch(() => null);
      if (fresh) return serverIssues(fresh, [{ fieldId: null, code }]);
    }
    serverIssues(state, errors.length ? errors : [{ fieldId: null, code }]);
  } catch {
    serverIssues(state, [{ fieldId: null, code: 'NETWORK' }]);
  } finally {
    busy(state, false);
  }
}
