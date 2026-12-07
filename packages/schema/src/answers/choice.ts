/**
 * Choice Answers: core/choice
 */

/**
 * Internal Dependencies
 */
import { MAX_OTHER_CHARS, OTHER_PREFIX } from '../fields/catalog';
import type { ChoiceSettings } from '../fields/choice';
import type { Field } from '../types/field';
import { type AnswerResult, failAnswer, isBlank, okAnswer } from './result';
import { cleanText } from './text';

/** Cleans one picked value: an option id, or `other:<text>` with trimmed text (null when the text is empty). */
function cleanPick(value: unknown): string | null | undefined {
  if (typeof value !== 'string') return undefined;
  const v = value.trim();
  if (!v.startsWith(OTHER_PREFIX)) return v === '' ? null : v;
  const text = cleanText(v.slice(OTHER_PREFIX.length), false);
  return text ? `${OTHER_PREFIX}${text.slice(0, MAX_OTHER_CHARS)}` : null;
}

/** `core/choice`: option ids (deduped, in option order), "Other" only when allowed, min/max for multiple. */
export function validateChoice(field: Field, raw: unknown): AnswerResult {
  const s = field.settings as Partial<ChoiceSettings>;
  if (isBlank(raw)) return okAnswer(null);
  const list = Array.isArray(raw) ? raw : [raw];
  const picks: string[] = [];
  for (const item of list) {
    const pick = cleanPick(item);
    if (pick === undefined) return failAnswer('INVALID_TYPE');
    if (pick !== null && !picks.includes(pick)) picks.push(pick);
  }
  if (picks.length === 0) return okAnswer(null);
  const ids = new Set((s.options ?? []).map((o) => o.id));
  let others = 0;
  for (const pick of picks) {
    if (pick.startsWith(OTHER_PREFIX)) {
      if (s.allowOther !== true) return failAnswer('OTHER_NOT_ALLOWED');
      others += 1;
    } else if (!ids.has(pick)) return failAnswer('INVALID_OPTION');
  }
  if (others > 1) return failAnswer('TOO_MANY_SELECTED');
  if (!s.multiple) return picks.length === 1 ? okAnswer(picks[0] ?? null) : failAnswer('TOO_MANY_SELECTED');
  if (s.maxSelected !== undefined && picks.length > s.maxSelected) return failAnswer('TOO_MANY_SELECTED');
  if (s.minSelected !== undefined && picks.length < s.minSelected) return failAnswer('TOO_FEW_SELECTED');
  const order = (s.options ?? []).map((o) => o.id);
  const rank = (p: string): number => (p.startsWith(OTHER_PREFIX) ? order.length : order.indexOf(p));
  return okAnswer([...picks].sort((a, b) => rank(a) - rank(b)));
}
