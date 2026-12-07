/**
 * Date and Boolean Answers: date, yes_no, consent
 */

/**
 * Internal Dependencies
 */
import type { DateSettings } from '../fields/date';
import type { Field } from '../types/field';
import { isIsoDate, isIsoLocalDateTime } from './formats';
import { type AnswerResult, failAnswer, isBlank, okAnswer, single } from './result';

/** Words that mean yes / no in raw form posts. */
const TRUE_WORDS = ['true', 'yes', 'on', '1'];
const FALSE_WORDS = ['false', 'no', 'off', '0'];

/** Raw value as a boolean, `null` when empty, `undefined` when not boolean. */
function readBoolean(raw: unknown): boolean | null | undefined {
  const v = single(raw);
  if (isBlank(v)) return null;
  if (typeof v === 'boolean') return v;
  if (typeof v === 'number') return v === 1 ? true : v === 0 ? false : undefined;
  if (typeof v !== 'string') return undefined;
  const t = v.trim().toLowerCase();
  if (TRUE_WORDS.includes(t)) return true;
  return FALSE_WORDS.includes(t) ? false : undefined;
}

/** `core/date`: real date (or local date-time) inside `min`/`max` (compared by date). */
export function validateDate(field: Field, raw: unknown): AnswerResult {
  const s = field.settings as Partial<DateSettings>;
  const v = single(raw);
  if (isBlank(v)) return okAnswer(null);
  if (typeof v !== 'string') return failAnswer('INVALID_DATE');
  const text = v.trim();
  const ok = s.format === 'datetime' ? isIsoLocalDateTime(text) : isIsoDate(text);
  if (!ok) return failAnswer('INVALID_DATE');
  const day = text.slice(0, 10);
  if (s.min !== undefined && day < s.min) return failAnswer('DATE_TOO_EARLY');
  if (s.max !== undefined && day > s.max) return failAnswer('DATE_TOO_LATE');
  return okAnswer(text);
}

/** `core/yes_no`: true or false. */
export function validateYesNo(_field: Field, raw: unknown): AnswerResult {
  const b = readBoolean(raw);
  return b === undefined ? failAnswer('INVALID_TYPE') : okAnswer(b);
}

/** `core/consent`: ticked = true; unticked stores no answer (so `required` means "must tick"). */
export function validateConsent(_field: Field, raw: unknown): AnswerResult {
  const b = readBoolean(raw);
  if (b === undefined) return failAnswer('INVALID_TYPE');
  return okAnswer(b === true ? true : null);
}
