/**
 * Client Validation
 *
 * The schema's answer validators (same rules as the server), plus required, "Other" text and upload state.
 */

/**
 * Internal Dependencies
 */
import { validateAnswer } from '@emforms/schema/client';
import { settingsParams } from '../shared/format';
import { OTHER_VALUE } from '../shared/protocol';
import { fieldErrorCode, summaryLine } from '../shared/required';
import { controlsOf, focusTarget, idOf, msg } from './dom';
import type { FormState } from './types';
import { otherText, readAnswer } from './values';

/** One failed field. */
export interface FieldIssue {
  /** Shell of the field. */
  shell: HTMLElement;
  /** Error text. */
  text: string;
}

/** Error code of one shell, or null when valid (the schema's `validateAnswer`, plus client-only checks). */
function check(state: FormState, shell: HTMLElement): string | null {
  const id = idOf(shell);
  const field = state.fields.get(id);
  const type = shell.dataset.type ?? '';
  if (!field || type === 'core/statement') return null;
  if (type === 'core/file') {
    const items = state.uploads.get(id) ?? [];
    if (items.some((u) => u.failed)) return 'UPLOAD_FAILED';
    if (items.some((u) => u.pending)) return 'UPLOAD_PENDING';
  }
  const controls = controlsOf(state.form, id);
  if (controls.some((c) => c.validity?.badInput)) return type === 'core/date' ? 'INVALID_DATE' : 'NOT_A_NUMBER';
  const value = readAnswer(state, field);
  if (value === undefined) return state.logic.required.has(id) ? 'REQUIRED' : null;
  const other = controls.some((c) => c.value === OTHER_VALUE && (!(c instanceof HTMLInputElement) || c.checked));
  if (other && !otherText(state.form, id)) return 'OTHER_REQUIRED';
  if (type === 'core/file') return null;
  const result = validateAnswer(field, value);
  return result.ok ? null : result.code;
}

/** Shows or clears the error of one shell. */
export function setError(shell: HTMLElement, text: string | null): void {
  const slot = shell.querySelector<HTMLElement>('[data-emf-error]');
  shell.classList.toggle('emf-field--error', text !== null);
  for (const c of shell.querySelectorAll('input:not([type=hidden]), select, textarea')) {
    if (text) c.setAttribute('aria-invalid', 'true');
    else c.removeAttribute('aria-invalid');
  }
  if (slot) slot.textContent = text ?? '';
}

/** Error text of a code on a shell (`REQUIRED` says what this type needs). */
export function errorText(state: FormState, shell: HTMLElement, code: string): string {
  const settings = state.fields.get(idOf(shell))?.settings ?? {};
  return msg(state, fieldErrorCode(code, shell.dataset.type ?? '', settings), settingsParams(settings));
}

/** Validates one shell and shows the result; returns the issue or null. */
export function validateShell(state: FormState, shell: HTMLElement): FieldIssue | null {
  const code = check(state, shell);
  const text = code ? errorText(state, shell, code) : null;
  setError(shell, text);
  return text ? { shell, text } : null;
}

/** Validates the given visible shells; returns the issues in order. */
export function validateShells(state: FormState, shells: HTMLElement[]): FieldIssue[] {
  return shells.flatMap((s) => {
    const issue = validateShell(state, s);
    return issue ? [issue] : [];
  });
}

/** Fills the summary box (field issues as links, form-level texts as items); empty hides it. */
export function showSummary(state: FormState, issues: FieldIssue[], formTexts: string[] = []): HTMLElement | null {
  const box = state.form.querySelector<HTMLElement>('[data-emf-summary]');
  const list = box?.querySelector('ul');
  if (!box || !list) return null;
  list.replaceChildren();
  for (const t of formTexts) {
    const li = document.createElement('li');
    li.textContent = t;
    list.append(li);
  }
  for (const { shell, text } of issues) {
    const li = document.createElement('li');
    const a = document.createElement('a');
    const target = focusTarget(shell);
    a.href = `#${target?.id ?? ''}`;
    a.dataset.emfFocus = idOf(shell);
    a.textContent = summaryLine(shell.querySelector('.emf-title')?.textContent ?? '', text);
    li.append(a);
    list.append(li);
  }
  box.hidden = issues.length + formTexts.length === 0;
  return box.hidden ? null : box;
}
