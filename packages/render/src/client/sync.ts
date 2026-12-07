/**
 * Logic Sync
 *
 * Re-runs the evaluator on every change, then updates visibility, required state, recall text and the view.
 */

/**
 * Internal Dependencies
 */
import type { Answers } from '@emforms/schema';
import { evaluateForm } from '@emforms/schema/logic';
import { controlsOf, idOf } from './dom';
import { renderView } from './nav';
import type { FormState } from './types';
import { answerText, collectAnswers } from './values';

/** Puts the required state on the controls (for assistive tech) and the "(optional)" marker. */
function syncRequired(state: FormState, shell: HTMLElement): void {
  const id = idOf(shell);
  const req = state.logic.required.has(id);
  const opt = shell.querySelector<HTMLElement>('[data-emf-opt]');
  if (opt) opt.hidden = req;
  const kept = state.form.querySelector(`[name="_kept.${id}"]`) !== null;
  for (const c of controlsOf(state.form, id)) {
    const box = c instanceof HTMLInputElement && c.type === 'checkbox' && shell.dataset.type === 'core/choice';
    if (box || c.type === 'hidden') continue;
    c.toggleAttribute('required', req && !(c.type === 'file' && kept));
  }
}

/** Fills every recall placeholder with the current answer text. */
function syncRecall(state: FormState, answers: Answers): void {
  for (const el of state.form.querySelectorAll<HTMLElement>('[data-emf-recall]')) {
    const id = el.dataset.emfRecall ?? '';
    const text = answerText(state, id, answers[id]) || el.dataset.emfFallback || '';
    // same text: keep the node (a recall inside an option label would lose its click in Safari)
    if (el.textContent !== text) el.textContent = text;
  }
}

/** Evaluates logic and updates the form; returns the "n of total" text. */
export function syncLogic(state: FormState): string {
  const answers = collectAnswers(state);
  state.logic = evaluateForm({ definition: state.cfg.def, answers });
  for (const shell of state.shells) syncRequired(state, shell);
  syncRecall(state, answers);
  return renderView(state);
}
