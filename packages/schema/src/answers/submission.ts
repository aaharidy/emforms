/**
 * Submission Validation
 *
 * The server's single check of a submit (the client runs the same code for inline errors).
 * Never trusts client logic: visibility is computed here and answers to hidden fields are dropped.
 */

/**
 * Internal Dependencies
 */
import { takesAnswer } from '../fields/catalog';
import type { Id } from '../ids';
import type { VarResolver } from '../logic/condition';
import { evaluateForm } from '../logic/evaluate';
import type { LogicState } from '../logic/types';
import type { Answers } from '../types/entry';
import type { FormDefinition } from '../types/form';
import type { AnswerErrorCode } from './result';
import { isBlank } from './result';
import { type AnswerValidators, validateAnswer } from './validate';

/** One field error. */
export interface FieldError {
  /** Field id. */
  fieldId: Id;
  /** Stable code, e.g. `REQUIRED`. */
  code: AnswerErrorCode;
}

/** Options of a submission check. */
export interface SubmissionOptions {
  /** Validators of add-on field types. */
  validators?: AnswerValidators;
  /** Add-on variable resolver for `var` operands. */
  resolveVar?: VarResolver;
}

/** Result of a submission check. */
export interface SubmissionResult {
  /** No errors. */
  ok: boolean;
  /** Normalised answers of visible fields only (empty answers left out). */
  answers: Answers;
  /** Errors in field order. */
  errors: FieldError[];
  /** Logic state computed from the valid answers. */
  state: LogicState;
}

/**
 * Validates raw answers: normalise each, evaluate logic on the valid ones,
 * then keep visible answers and report errors and missing required fields of visible fields only.
 */
export function validateSubmission(
  definition: FormDefinition,
  raw: Readonly<Record<string, unknown>>,
  options: SubmissionOptions = {},
): SubmissionResult {
  const input = raw ?? {};
  const normalised: Answers = {};
  const invalid = new Map<Id, AnswerErrorCode>();
  for (const field of definition.fields) {
    if (!takesAnswer(field.type)) continue;
    const value = Object.hasOwn(input, field.id) ? input[field.id] : undefined;
    const result = validateAnswer(field, value, options.validators);
    if (!result.ok) {
      if (result.code !== 'UNSUPPORTED_FIELD_TYPE' || field.required === true || !isBlank(value))
        invalid.set(field.id, result.code);
    } else if (result.value !== null) normalised[field.id] = result.value;
  }
  const state = evaluateForm(
    options.resolveVar
      ? { definition, answers: normalised, resolveVar: options.resolveVar }
      : { definition, answers: normalised },
  );
  const answers: Answers = {};
  const errors: FieldError[] = [];
  for (const field of definition.fields) {
    if (!state.visible.has(field.id)) continue;
    const code = invalid.get(field.id);
    if (code !== undefined) errors.push({ fieldId: field.id, code });
    else if (Object.hasOwn(normalised, field.id)) answers[field.id] = normalised[field.id] ?? null;
    else if (state.required.has(field.id)) errors.push({ fieldId: field.id, code: 'REQUIRED' });
  }
  return { ok: errors.length === 0, answers, errors, state };
}
