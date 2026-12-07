/**
 * Ending View
 *
 * After a good submit: clone the chosen ending template, fill its recall text and focus it (or follow its redirect).
 */

/**
 * Internal Dependencies
 */
import { getClientRegistry } from './registry';
import type { FormState } from './types';
import { answerText, collectAnswers } from './values';

/**
 * Removes an empty recall placeholder with the separator it leaves (final ending view only):
 * "Thanks, ·!" → "Thanks!", "Hi ·, more" → "Hi, more", "·, welcome" → "welcome" (same rules as the schema's text).
 */
export function collapseRecall(el: HTMLElement): void {
  const prev = el.previousSibling?.nodeType === 3 ? el.previousSibling : null;
  const next = el.nextSibling?.nodeType === 3 ? el.nextSibling : null;
  const after = next?.textContent ?? '';
  const ends = !el.nextSibling || (next !== null && /^[ \t]*(?:[.!?,;:)\]]|$)/.test(after));
  if (!prev?.textContent?.trim() && next) next.textContent = after.replace(/^[ \t]*,?[ \t]*/, '');
  else if (prev) prev.textContent = (prev.textContent ?? '').replace(ends ? /[ \t]*,?[ \t]*$/ : /[ \t]+$/, '');
  el.remove();
}

/** Replaces the form with the chosen ending (or follows its redirect). */
export function showEnding(state: FormState, id: string | null | undefined): void {
  const answers = collectAnswers(state);
  const tpl =
    state.form.querySelector<HTMLTemplateElement>(`template[data-emf-ending="${id ?? ''}"]`) ??
    state.form.querySelector<HTMLTemplateElement>('template[data-emf-ending]');
  const redirect = tpl?.dataset.redirect;
  if (redirect && !state.opts.preview) {
    location.assign(redirect);
    return;
  }
  const view = tpl?.content.cloneNode(true) as DocumentFragment | undefined;
  if (!view) return;
  for (const el of view.querySelectorAll<HTMLElement>('[data-emf-recall]')) {
    const fid = el.dataset.emfRecall ?? '';
    el.textContent = answerText(state, fid, answers[fid]) || el.dataset.emfFallback || '';
    if (!el.textContent) collapseRecall(el);
  }
  state.form.replaceChildren(view);
  state.form.classList.add('emf--done');
  state.form.querySelector<HTMLElement>('[data-emf-ending-view]')?.focus();
  getClientRegistry().emit('ending', { form: state.cfg.form, ending: tpl?.dataset.emfEnding ?? null, el: state.form });
}
