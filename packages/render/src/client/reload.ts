/**
 * Reload After FORM_CHANGED
 *
 * The form was published again while the visitor filled it in. Fetch the live form from the public `render` route,
 * swap it in, put back the answers whose field ids still exist, then boot it. Files must be picked again.
 * Loaded on demand, so it costs nothing until a form changes under a visitor.
 */

/**
 * Internal Dependencies
 */
import type { AnswerValue, Answers } from '@emforms/schema';
import { FORM_FIELDS, OTHER_VALUE, unwrapReply } from '../shared/protocol';
import { bootForm } from './boot';
import { controlsOf } from './dom';
import type { FormState } from './types';

/** What the `render` route answers (only the HTML is used). */
interface RenderReply {
  /** Server-rendered form HTML (escaped by the SSR `h` tag, same as on the page). */
  html: string;
}

/** Text values of one answer as the controls hold them. */
function asTexts(type: string, value: AnswerValue): string[] {
  const list = Array.isArray(value) ? value : [value];
  return list.map((v) => (typeof v === 'boolean' && type === 'core/yes_no' ? (v ? 'yes' : 'no') : String(v)));
}

/** Puts one answer back into a field's controls (file fields are skipped). */
function fill(form: HTMLFormElement, id: string, type: string, value: AnswerValue): void {
  if (type === 'core/file') return;
  const texts = asTexts(type, value);
  const other = texts.find((s) => s.startsWith('other:'));
  for (const c of controlsOf(form, id)) {
    if (c instanceof HTMLInputElement && (c.type === 'radio' || c.type === 'checkbox')) {
      c.checked =
        type === 'core/consent'
          ? value === true
          : texts.includes(c.value) || (c.value === OTHER_VALUE && other !== undefined);
    } else if (!(c instanceof HTMLInputElement && c.type === 'file')) {
      c.value = texts[0] ?? '';
    }
  }
  const otherInput = form.querySelector<HTMLInputElement>(`[name="${FORM_FIELDS.other}${id}"]`);
  if (other !== undefined && otherInput) otherInput.value = other.slice(6);
}

/** Fetches the live form, swaps it in with the kept answers and boots it; null when that failed. */
export async function reloadForm(state: FormState, answers: Answers): Promise<FormState | null> {
  const back = state.form.querySelector<HTMLInputElement>(`[name="${FORM_FIELDS.back}"]`)?.value ?? '';
  const q = new URLSearchParams({ form: state.cfg.form, ...(back ? { back } : {}) });
  const mode = state.form.dataset.mode;
  if (mode === 'classic' || mode === 'conversational') q.set('mode', mode);
  const res = await fetch(`${state.cfg.api}/render?${q}`, {
    credentials: 'same-origin',
    headers: { accept: 'application/json' },
  });
  const data = unwrapReply<RenderReply>(await res.json().catch(() => null));
  if (!res.ok || typeof data?.html !== 'string') return null;
  const tpl = document.createElement('template');
  tpl.innerHTML = data.html;
  const next = tpl.content.firstElementChild;
  if (!(next instanceof HTMLFormElement)) {
    if (next) state.form.replaceWith(next);
    return null;
  }
  for (const [id, value] of Object.entries(answers)) {
    const type = state.fields.get(id)?.type;
    if (type && value !== undefined && value !== null) fill(next, id, type, value);
  }
  state.form.replaceWith(next);
  return bootForm(next, state.root, state.opts);
}
