/**
 * Recall Tokens
 *
 * `{{answer:<fieldId>}}` or `{{answer:<fieldId>|<fallback>}}` in labels, descriptions, endings and email texts.
 * An empty answer shows the fallback; with neither, the token goes away with its separator ("Thanks, !" → "Thanks!").
 */

/**
 * Internal Dependencies
 */
import type { Id } from '../ids';
import { RECALL_TOKEN_PATTERN, type RecallToken } from '../types/recall';

/** Marks an empty token until `collapseEmpty` removes it. */
export const EMPTY_RECALL = '';

/** Fresh global copy of the token pattern (the shared one is stateful). */
function tokenRegex(): RegExp {
  return new RegExp(RECALL_TOKEN_PATTERN.source, 'g');
}

/** Builds a token from a pattern match. */
function tokenOf(m: RegExpMatchArray | RegExpExecArray): RecallToken {
  const fallback = m[3]?.trim();
  return { kind: 'answer', fieldId: m[2] ?? '', ...(fallback ? { fallback } : {}), raw: m[0] };
}

/** All recall tokens in a text, in order. */
export function parseRecall(text: string): RecallToken[] {
  if (typeof text !== 'string' || !text.includes('{{')) return [];
  return [...text.matchAll(tokenRegex())].map(tokenOf);
}

/** Field ids recalled in a text, deduped, in order. */
export function recallFieldIds(text: string): Id[] {
  return [...new Set(parseRecall(text).map((t) => t.fieldId))];
}

/** Builds the token text for a field: `{{answer:q_name}}`. */
export function recallToken(fieldId: Id): string {
  return `{{answer:${fieldId}}}`;
}

/**
 * Removes `EMPTY_RECALL` marks with the separator they leave behind:
 * "Thanks, ·!" → "Thanks!", "Hi ·, more" → "Hi, more", "·, welcome" → "welcome", "Dear · Smith" → "Dear Smith".
 */
export function collapseEmpty(text: string): string {
  if (!text.includes(EMPTY_RECALL)) return text;
  return text
    .replace(/^[ \t]*[ \t]*,?[ \t]*/gm, '')
    .replace(/[ \t]*,?[ \t]*(?=[ \t]*(?:[.!?,;:)\]]|$))/gm, '')
    .replace(/[ \t]*/g, '');
}

/** Replaces every token with `lookup(fieldId)`, else its fallback, else collapses it (plain text; escape for HTML). */
export function resolveRecall(text: string, lookup: (fieldId: Id) => string): string {
  if (typeof text !== 'string' || !text.includes('{{')) return text;
  const out = text.replace(tokenRegex(), (...m: string[]) => {
    const token = tokenOf(m as unknown as RegExpMatchArray);
    return lookup(token.fieldId) || token.fallback || EMPTY_RECALL;
  });
  return collapseEmpty(out);
}
