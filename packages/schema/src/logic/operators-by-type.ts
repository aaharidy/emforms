/**
 * Operators per Answer Kind
 *
 * What the logic editor offers for a question, and what the definition check accepts.
 */

/**
 * Internal Dependencies
 */
import { type AnswerKind, answerKindOf } from '../fields/catalog';
import type { LogicOp } from '../types/logic';

/** Allowed operators per answer kind. */
export const OPERATORS_BY_KIND: Readonly<Record<AnswerKind, readonly LogicOp[]>> = {
  text: ['eq', 'neq', 'in', 'contains', 'filled', 'empty'],
  number: ['eq', 'neq', 'in', 'gt', 'gte', 'lt', 'lte', 'filled', 'empty'],
  date: ['eq', 'neq', 'gt', 'gte', 'lt', 'lte', 'filled', 'empty'],
  choice: ['eq', 'neq', 'in', 'contains', 'filled', 'empty'],
  boolean: ['eq', 'neq', 'filled', 'empty'],
  file: ['filled', 'empty'],
  none: [],
};

/** Operators allowed when the left side is a field of this type (add-on types get the text set). */
export function operatorsForType(type: string, kind: AnswerKind = answerKindOf(type)): readonly LogicOp[] {
  return OPERATORS_BY_KIND[kind];
}
