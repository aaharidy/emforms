/**
 * Question Spine
 *
 * The one numbering every screen shares: question `03` is "03" in the builder, logic, entries and analytics.
 */

/**
 * Internal Dependencies
 */
import type { Field } from '@emforms/schema';

/** Types without a spine number (page breaks show as "Page N", hidden fields as "H"). */
const UNNUMBERED = new Set(['core/page_break', 'core/hidden']);

/** Types that take no answer. */
const NO_ANSWER = new Set(['core/page_break', 'core/statement']);

/** One spine entry. */
export interface SpineItem {
  /** The field. */
  field: Field;
  /** Index in the field list. */
  index: number;
  /** Two-digit number (`03`), `H` for hidden fields, or null for page breaks. */
  number: string | null;
  /** Page number (1-based) the field is on. */
  page: number;
}

/** Numbers the fields of a definition. */
export function buildSpine(fields: readonly Field[]): SpineItem[] {
  let n = 0;
  let page = 1;
  return fields.map((field, index) => {
    if (field.type === 'core/page_break') page += index === 0 ? 0 : 1;
    let number: string | null = null;
    if (field.type === 'core/hidden') number = 'H';
    else if (!UNNUMBERED.has(field.type)) {
      n += 1;
      number = String(n).padStart(2, '0');
    }
    return { field, index, number, page };
  });
}

/** Map of field id → spine number. */
export function spineNumbers(fields: readonly Field[]): Map<string, string> {
  const out = new Map<string, string>();
  for (const s of buildSpine(fields)) if (s.number) out.set(s.field.id, s.number);
  return out;
}

/** Label as plain text: recall tokens become `[03]`, markup markers are dropped. */
export function labelText(text: string, numbers: ReadonlyMap<string, string>): string {
  return text
    .replace(
      /\{\{answer:([a-z][a-z0-9_]{0,30})(?:\|[^{}|\r\n]*)?\}\}/g,
      (_m, id: string) => `[${numbers.get(id) ?? '?'}]`,
    )
    .replace(/\*\*(.+?)\*\*/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1');
}

/** True when the field takes an answer (and can be used in logic, recall and columns). */
export function hasAnswer(field: Field): boolean {
  return !NO_ANSWER.has(field.type);
}

/** Fields that take an answer and are not files (inbox columns, logic sources). */
export function answerFields(fields: readonly Field[]): Field[] {
  return fields.filter((f) => hasAnswer(f) && f.type !== 'core/file');
}
