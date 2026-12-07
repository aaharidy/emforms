/**
 * Recall Labels for the Admin
 *
 * A question label as plain text where each recall token names the question it reads: "Your work email,
 * {{answer:q_name}}?" → "Your work email, [What is your name?]?". For table headers, drawers, mappers and reports.
 */

/**
 * Internal Dependencies
 */
import type { Field } from '../types/field';
import { markupToText } from './inline';

/** Longest question name inside the brackets before it is cut with "…". */
const MAX_NAME = 40;

/** Plain label with recall tokens shown as `[<question label>]` (`[?]` for a removed question). */
export function recallLabel(text: string, fields: readonly Pick<Field, 'id' | 'label'>[]): string {
  if (typeof text !== 'string') return '';
  const names = new Map(fields.map((f) => [f.id, f.label]));
  return markupToText(text, (id) => {
    const inner = names.get(id);
    if (inner === undefined) return '[?]';
    const name = markupToText(inner, () => '…').trim();
    return `[${name.length > MAX_NAME ? `${name.slice(0, MAX_NAME - 1)}…` : name || '?'}]`;
  });
}
