/**
 * Condition Evaluation
 */

/**
 * Internal Dependencies
 */
import type { Id } from '../ids';
import { MAX_CONDITION_DEPTH } from '../limits';
import type { AnswerValue, Answers } from '../types/entry';
import type { Condition, Operand } from '../types/logic';
import { applyOperator } from './operators';
import { isComparison, isComparisonComplete } from './refs';

/** Resolves a `{ var }` operand (Pro calculations, v1.1). Free has none, so vars read as empty. */
export type VarResolver = (name: string, answers: Readonly<Answers>) => string | number | boolean | string[] | null;

/** How a condition reads values. */
export interface ConditionReader {
  /** Effective answer of a field (null when hidden, skipped or unanswered). */
  field(id: Id): AnswerValue | undefined;
  /** Add-on variable value, or null. */
  variable(name: string): string | number | boolean | string[] | null;
}

/** Value of one operand. */
function readOperand(operand: Operand | undefined, reader: ConditionReader): unknown {
  if (!operand) return null;
  if ('field' in operand) return reader.field(operand.field) ?? null;
  if ('var' in operand) return reader.variable(operand.var);
  if ('value' in operand) return operand.value;
  return null;
}

/** Evaluates a condition tree. Unfinished comparisons and over-deep trees are false. `all: []` is true, `any: []` false. */
export function evaluateCondition(condition: Condition, reader: ConditionReader, depth = 1): boolean {
  if (depth > MAX_CONDITION_DEPTH || typeof condition !== 'object' || condition === null) return false;
  if ('all' in condition) return (condition.all ?? []).every((c) => evaluateCondition(c, reader, depth + 1));
  if ('any' in condition) return (condition.any ?? []).some((c) => evaluateCondition(c, reader, depth + 1));
  if ('not' in condition) return !evaluateCondition(condition.not, reader, depth + 1);
  if (!isComparison(condition) || !isComparisonComplete(condition)) return false;
  return applyOperator(condition.op, readOperand(condition.left, reader), readOperand(condition.right, reader));
}

/** Reader over a plain answers map (no visibility), for integration conditions and tests. */
export function answersReader(answers: Readonly<Answers>, resolveVar?: VarResolver): ConditionReader {
  return {
    field: (id) => (Object.hasOwn(answers, id) ? answers[id] : null),
    variable: (name) => (resolveVar ? resolveVar(name, answers) : null),
  };
}
