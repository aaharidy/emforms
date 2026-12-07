/**
 * Answer Zod Bridge
 *
 * Wraps the pure answer validators as Zod schemas, for `defineField().value()` in core builtins and add-ons.
 */

/**
 * External Dependencies
 */
import { z } from 'zod';

/**
 * Internal Dependencies
 */
import { type AnswerValidators, validateAnswer } from '../answers/validate';
import type { AnswerValue } from '../types/entry';
import type { Field } from '../types/field';

/** Zod schema that validates and normalises one raw answer of a field (output = stored value or null). */
export function answerSchemaFor(field: Field, validators?: AnswerValidators): z.ZodType<AnswerValue> {
  return z.unknown().transform((raw, ctx) => {
    const r = validateAnswer(field, raw, validators);
    if (r.ok) return r.value;
    ctx.addIssue({ code: 'custom', message: r.code, params: { code: r.code } });
    return z.NEVER;
  }) as unknown as z.ZodType<AnswerValue>;
}
