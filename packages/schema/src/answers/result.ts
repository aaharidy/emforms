/**
 * Answer Validation Results
 */

/**
 * Internal Dependencies
 */
import type { Field } from '../types/field';
import type { AnswerValue } from '../types/entry';

/** Stable error codes of answer validation (shown as field errors, stored in no-JS drafts). */
export const ANSWER_ERROR_CODES = [
  'REQUIRED',
  'INVALID_TYPE',
  'TOO_SHORT',
  'TOO_LONG',
  'INVALID_EMAIL',
  'INVALID_PHONE',
  'INVALID_URL',
  'NOT_A_NUMBER',
  'NOT_AN_INTEGER',
  'TOO_SMALL',
  'TOO_LARGE',
  'STEP_MISMATCH',
  'OUT_OF_RANGE',
  'INVALID_DATE',
  'DATE_TOO_EARLY',
  'DATE_TOO_LATE',
  'INVALID_OPTION',
  'OTHER_NOT_ALLOWED',
  'TOO_FEW_SELECTED',
  'TOO_MANY_SELECTED',
  'FILE_TOO_LARGE',
  'TOO_MANY_FILES',
  'FILE_TYPE_NOT_ALLOWED',
  'UNSUPPORTED_FIELD_TYPE',
] as const;

/** One answer error code (add-on validators may return their own UPPER_SNAKE codes). */
export type AnswerErrorCode = (typeof ANSWER_ERROR_CODES)[number] | (string & {});

/** Outcome of validating one raw answer. `value: null` means "no answer". */
export type AnswerResult =
  | {
      /** Valid (or empty). */
      ok: true;
      /** Normalised value to store, or null when empty. */
      value: AnswerValue;
    }
  | {
      /** Invalid. */
      ok: false;
      /** Why. */
      code: AnswerErrorCode;
    };

/** Validates one raw answer of a field type (core types are built in; add-on types bring their own). */
export type AnswerValidator = (field: Field, raw: unknown) => AnswerResult;

/** Valid result. */
export function okAnswer(value: AnswerValue): AnswerResult {
  return { ok: true, value };
}

/** Error result. */
export function failAnswer(code: AnswerErrorCode): AnswerResult {
  return { ok: false, code };
}

/** One value from a raw input: a one-item list is unwrapped, an empty one is null, longer lists stay lists (and fail type checks). */
export function single(raw: unknown): unknown {
  if (!Array.isArray(raw)) return raw;
  if (raw.length === 0) return null;
  return raw.length === 1 ? raw[0] : raw;
}

/** True for null, undefined, blank text or an empty list. */
export function isBlank(raw: unknown): boolean {
  if (raw === null || raw === undefined) return true;
  if (typeof raw === 'string') return raw.trim() === '';
  return Array.isArray(raw) && raw.every(isBlank);
}
