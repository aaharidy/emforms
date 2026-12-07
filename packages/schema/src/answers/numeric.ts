/**
 * Numeric Answers: number, rating, nps, scale
 */

/**
 * Internal Dependencies
 */
import type { NumberSettings } from '../fields/number';
import type { RatingSettings } from '../fields/rating';
import type { ScaleSettings } from '../fields/scale';
import { toNumber } from '../logic/operators';
import type { Field } from '../types/field';
import { type AnswerResult, failAnswer, isBlank, okAnswer, single } from './result';

/** Tolerance for step checks on decimals (0.1 + 0.2). */
const STEP_EPSILON = 1e-9;

/** Raw value as a number, `null` when empty, `undefined` when not numeric. */
function readNumber(raw: unknown): number | null | undefined {
  const v = single(raw);
  if (isBlank(v)) return null;
  return toNumber(v) ?? undefined;
}

/** `core/number`: min, max and step (step counts from `min`, or 0). */
export function validateNumber(field: Field, raw: unknown): AnswerResult {
  const s = field.settings as Partial<NumberSettings>;
  const n = readNumber(raw);
  if (n === undefined) return failAnswer('NOT_A_NUMBER');
  if (n === null) return okAnswer(null);
  if (Math.abs(n) > Number.MAX_SAFE_INTEGER) return failAnswer(n < 0 ? 'TOO_SMALL' : 'TOO_LARGE');
  if (s.min !== undefined && n < s.min) return failAnswer('TOO_SMALL');
  if (s.max !== undefined && n > s.max) return failAnswer('TOO_LARGE');
  if (s.step !== undefined) {
    const steps = (n - (s.min ?? 0)) / s.step;
    if (Math.abs(steps - Math.round(steps)) > STEP_EPSILON * Math.max(1, Math.abs(steps)))
      return failAnswer('STEP_MISMATCH');
  }
  return okAnswer(n);
}

/** Integer inside `[min, max]`. */
function integerIn(raw: unknown, min: number, max: number): AnswerResult {
  const n = readNumber(raw);
  if (n === undefined) return failAnswer('NOT_A_NUMBER');
  if (n === null) return okAnswer(null);
  if (!Number.isInteger(n)) return failAnswer('NOT_AN_INTEGER');
  return n < min || n > max ? failAnswer('OUT_OF_RANGE') : okAnswer(n);
}

/** `core/rating`: 1 to `max`. */
export function validateRating(field: Field, raw: unknown): AnswerResult {
  return integerIn(raw, 1, (field.settings as Partial<RatingSettings>).max ?? 5);
}

/** `core/nps`: 0 to 10. */
export function validateNps(_field: Field, raw: unknown): AnswerResult {
  return integerIn(raw, 0, 10);
}

/** `core/scale`: `min` to `max`. */
export function validateScale(field: Field, raw: unknown): AnswerResult {
  const s = field.settings as Partial<ScaleSettings>;
  return integerIn(raw, s.min ?? 1, s.max ?? 5);
}
