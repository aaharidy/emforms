/**
 * Answer Values
 *
 * Reads typed answers from the DOM (the same shapes the server validates).
 */

/**
 * Internal Dependencies
 */
import type { AnswerValue, Answers, Field } from '@emforms/schema';
import { FORM_FIELDS, OTHER_VALUE } from '../shared/protocol';
import { type Control, controlsOf } from './dom';
import type { FormState } from './types';

/** Numeric field types. */
const NUMERIC = new Set(['core/number', 'core/rating', 'core/nps', 'core/scale']);

/** Picked option values of a radio / checkbox group or select. */
function picked(controls: Control[]): string[] {
  return controls
    .filter((c) => (c instanceof HTMLInputElement && (c.type === 'radio' || c.type === 'checkbox') ? c.checked : true))
    .map((c) => c.value)
    .filter((v) => v !== '');
}

/** "Other" text of a choice field. */
export function otherText(form: HTMLFormElement, id: string): string {
  return form.querySelector<HTMLInputElement>(`[name="${FORM_FIELDS.other}${id}"]`)?.value.trim() ?? '';
}

/** Upload ids of a file field (kept files + finished uploads). */
function fileIds(state: FormState, id: string): string[] {
  const kept = Array.from(
    state.form.querySelectorAll<HTMLInputElement>(`[name="${FORM_FIELDS.kept}${id}"]`),
    (i) => i.value,
  );
  const done = (state.uploads.get(id) ?? []).flatMap((u) => (u.id ? [u.id] : []));
  return [...kept, ...done];
}

/** Reads one answer; undefined when empty. */
export function readAnswer(state: FormState, field: Field): AnswerValue | undefined {
  const { form } = state;
  const { id, type } = field;
  if (type === 'core/file') {
    const ids = fileIds(state, id);
    return ids.length ? ids : undefined;
  }
  const controls = controlsOf(form, id);
  if (!controls.length) return undefined;
  if (type === 'core/consent') return picked(controls).length ? true : undefined;
  if (type === 'core/yes_no') {
    const v = picked(controls)[0];
    return v === undefined ? undefined : v === 'yes';
  }
  if (type === 'core/choice') {
    const values = picked(controls).map((v) => (v === OTHER_VALUE ? `other:${otherText(form, id)}` : v));
    const multiple = controls[0] instanceof HTMLInputElement && controls[0].type === 'checkbox';
    if (!values.length) return undefined;
    return multiple ? values : values[0];
  }
  const raw = picked(controls)[0]?.trim() ?? '';
  if (raw === '') return undefined;
  if (NUMERIC.has(type)) {
    const n = Number(raw);
    return Number.isFinite(n) ? n : raw;
  }
  return raw;
}

/** Reads answers of the given fields (all answerable fields when omitted). */
export function collectAnswers(state: FormState, only?: ReadonlySet<string>): Answers {
  const out: Answers = {};
  for (const field of state.fields.values()) {
    if (field.type === 'core/statement' || field.type === 'core/page_break') continue;
    if (only && !only.has(field.id)) continue;
    const v = readAnswer(state, field);
    if (v !== undefined) out[field.id] = v;
  }
  return out;
}

/** Plain text of an answer for recall (option labels for choices). */
export function answerText(state: FormState, id: string, value: AnswerValue | undefined): string {
  if (value === undefined || value === null) return '';
  const list = Array.isArray(value) ? value : [value];
  return list
    .map((v) => {
      const s = typeof v === 'boolean' ? (v ? 'yes' : 'no') : String(v);
      if (s.startsWith('other:')) return s.slice(6);
      const input = state.form.querySelector<HTMLInputElement>(`[name="${id}"][value="${s.replace(/"/g, '')}"]`);
      const label = input?.closest('label')?.querySelector('.emf-option__text')?.textContent;
      const option = state.form.querySelector<HTMLOptionElement>(
        `select[name="${id}"] option[value="${s.replace(/"/g, '')}"]`,
      );
      return label ?? option?.textContent ?? s;
    })
    .join(', ');
}
