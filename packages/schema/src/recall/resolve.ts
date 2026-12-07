/**
 * Recall Resolution against Answers
 */

/**
 * Internal Dependencies
 */
import { type AnswerTextOptions, answerToText } from '../answers/to-text';
import type { Id } from '../ids';
import type { Answers } from '../types/entry';
import type { Field } from '../types/field';
import type { FormDefinition } from '../types/form';
import { resolveRecall } from './tokens';

/** Lookup that turns a field id into its answer text (empty when unknown, hidden or unanswered). */
export function answerLookup(
  definition: Pick<FormDefinition, 'fields'>,
  answers: Readonly<Answers>,
  options: AnswerTextOptions & { visible?: ReadonlySet<Id> } = {},
): (fieldId: Id) => string {
  const byId = new Map<Id, Field>(definition.fields.map((f) => [f.id, f]));
  return (fieldId) => {
    if (options.visible && !options.visible.has(fieldId)) return '';
    if (!Object.hasOwn(answers, fieldId)) return '';
    return answerToText(byId.get(fieldId), answers[fieldId], options);
  };
}

/** Replaces recall tokens in a text with answer text (plain; escape it for HTML). */
export function resolveRecallText(
  text: string,
  definition: Pick<FormDefinition, 'fields'>,
  answers: Readonly<Answers>,
  options: AnswerTextOptions & { visible?: ReadonlySet<Id> } = {},
): string {
  return resolveRecall(text, answerLookup(definition, answers, options));
}
