/**
 * DOM Helpers
 */

/**
 * Internal Dependencies
 */
import { formatMessage } from '../shared/format';
import type { FormState } from './types';

/** Any form control we read. */
export type Control = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;

/** Controls named after a field id. */
export function controlsOf(form: HTMLFormElement, id: string): Control[] {
  return Array.from(form.querySelectorAll<Control>(`[name="${id}"]`));
}

/** Field id of a shell. */
export function idOf(shell: HTMLElement): string {
  return shell.dataset.field ?? '';
}

/** Shell that owns an element. */
export function shellOf(el: Element | null): HTMLElement | null {
  return el?.closest<HTMLElement>('[data-emf-step]') ?? null;
}

/** First control to focus in a shell (checked option first). */
export function focusTarget(shell: HTMLElement): HTMLElement | null {
  return (
    shell.querySelector<HTMLElement>('input:checked:not([type=hidden])') ??
    shell.querySelector<HTMLElement>('input:not([type=hidden]), select, textarea, button')
  );
}

/** Message text from the config, with `{name}` params. */
export function msg(state: FormState, key: string, params?: Record<string, string | number>): string {
  return formatMessage(state.cfg.msg[key] ?? state.cfg.msg.INVALID ?? key, params);
}

/** Announces text in the form's polite live region. */
export function announce(state: FormState, text: string): void {
  const live = state.form.querySelector<HTMLElement>('[data-emf-live]');
  if (!live) return;
  live.textContent = '';
  // a new text node re-triggers the announcement
  setTimeout(() => {
    live.textContent = text;
  }, 30);
}
