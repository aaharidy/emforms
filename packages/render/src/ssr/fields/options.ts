/**
 * Option List Helper
 *
 * Radios or checkboxes inside a group shell (choice, yes/no, rating, NPS, scale).
 */

/**
 * Internal Dependencies
 */
import type { AnyFieldContext } from '../context';
import { h, type Html } from '../html';

/** One option to render. */
export interface OptionItem {
  /** Submitted value. */
  value: string;
  /** Visible content (safe HTML). */
  content: Html;
  /** Conversational shortcut key (A-Z, Y/N, 0-9), shown only in conversational mode. */
  key?: string;
  /** Draw the key as a chip; off where the key is the label itself (numbers) or would crowd icons (stars). */
  showKey?: boolean;
  /** Selected (draft value). */
  checked: boolean;
}

/** How the list looks and behaves. */
export interface OptionListOptions {
  /** Radio (one) or checkbox (many). */
  type: 'radio' | 'checkbox';
  /** Layout class: `list`, `cards`, `pills` or `rating`. */
  look: 'list' | 'cards' | 'pills' | 'rating';
  /** Put `required` on each input (radios only; one checked satisfies it). */
  required: boolean;
  /** Extra attributes on the list wrapper. */
  attrs?: Html;
}

/** Safe id suffix for an option value. */
function suffix(value: string): string {
  return value.replace(/[^a-zA-Z0-9_-]/g, '_');
}

/** Renders the options; ids are `<inputId>-<value>`. */
export function renderOptionList(ctx: AnyFieldContext, items: OptionItem[], opts: OptionListOptions): Html {
  const { field, inputId } = ctx;
  const invalid = ctx.errorText ? h` aria-invalid="true"` : '';
  const list = items.map((item) => {
    const id = `${inputId}-${suffix(item.value)}`;
    const key =
      item.key && item.showKey !== false ? h`<span class="emf-key" aria-hidden="true">${item.key}</span>` : '';
    return h`<label class="emf-option" for="${id}"${item.key ? h` data-key="${item.key}"` : ''}><input class="emf-option__input" type="${opts.type}" id="${id}" name="${field.id}" value="${item.value}"${item.checked ? h` checked` : ''}${opts.required ? h` required` : ''}${invalid}>${key}<span class="emf-option__text">${item.content}</span></label>`;
  });
  return h`<div class="emf-options emf-options--${opts.look}"${opts.attrs ?? ''}>${list}</div>`;
}

/** Answer values of a draft as strings (for `checked`). */
export function selectedValues(value: unknown): Set<string> {
  if (Array.isArray(value)) return new Set(value.map(String));
  if (value === null || value === undefined || value === '') return new Set();
  if (typeof value === 'boolean') return new Set([value ? 'yes' : 'no']);
  return new Set([String(value)]);
}

/** Letter key for an option index (A-Z), or none past Z. */
export function letterKey(index: number): string | undefined {
  return index < 26 ? String.fromCharCode(65 + index) : undefined;
}
