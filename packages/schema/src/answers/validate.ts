/**
 * Answer Validation Dispatch
 */

/**
 * Internal Dependencies
 */
import type { CoreFieldType } from '../fields/catalog';
import type { Field } from '../types/field';
import { validateChoice } from './choice';
import { validateFile } from './file';
import { validateConsent, validateDate, validateYesNo } from './misc';
import { validateNps, validateNumber, validateRating, validateScale } from './numeric';
import { type AnswerResult, type AnswerValidator, failAnswer, okAnswer } from './result';
import { validateEmail, validateHidden, validateLongText, validatePhone, validateShortText, validateUrl } from './text';

/** Layout types take no answer; anything sent for them is dropped. */
const noAnswer: AnswerValidator = () => okAnswer(null);

/** Built-in validator of every core type. */
export const CORE_ANSWER_VALIDATORS: Readonly<Record<CoreFieldType, AnswerValidator>> = {
  'core/short_text': validateShortText,
  'core/long_text': validateLongText,
  'core/email': validateEmail,
  'core/phone': validatePhone,
  'core/url': validateUrl,
  'core/number': validateNumber,
  'core/date': validateDate,
  'core/choice': validateChoice,
  'core/yes_no': validateYesNo,
  'core/consent': validateConsent,
  'core/rating': validateRating,
  'core/nps': validateNps,
  'core/scale': validateScale,
  'core/file': validateFile,
  'core/hidden': validateHidden,
  'core/statement': noAnswer,
  'core/page_break': noAnswer,
};

/** Add-on validators keyed by field type id (from the registry). */
export type AnswerValidators = Readonly<Record<string, AnswerValidator>>;

/**
 * Validates and normalises one raw answer (JSON value, or multipart `string | string[]`).
 * Empty input is valid with `value: null`; `required` is checked by `validateSubmission()`.
 */
export function validateAnswer(field: Field, raw: unknown, validators: AnswerValidators = {}): AnswerResult {
  const validator = (CORE_ANSWER_VALIDATORS as Record<string, AnswerValidator>)[field.type] ?? validators[field.type];
  if (!validator) return failAnswer('UNSUPPORTED_FIELD_TYPE');
  try {
    return validator(field, raw);
  } catch {
    return failAnswer('INVALID_TYPE');
  }
}
