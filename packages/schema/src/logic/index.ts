/**
 * @emforms/schema/logic
 *
 * The one logic evaluator. Pure, no dependencies (no Zod), same code in the client, on the server
 * and in the builder preview. Never re-implement it elsewhere.
 */

export { atPosition, compileLogic, type JumpEffect, type LogicPlan, topoOrder, type VisibilityEffect } from './compile';
export { answersReader, type ConditionReader, evaluateCondition, type VarResolver } from './condition';
export { evaluateForm } from './evaluate';
export {
  type FormPage,
  missingRequired,
  nextField,
  nextPage,
  pagesOf,
  previousField,
  previousPage,
} from './navigation';
export { applyOperator, isEmptyValue, type OperandValue, scalarEquals, toNumber, UNARY_OPS } from './operators';
export { OPERATORS_BY_KIND, operatorsForType } from './operators-by-type';
export {
  conditionDepth,
  conditionFields,
  isComparison,
  isComparisonComplete,
  isConditionComplete,
  isRuleComplete,
  isRuleOn,
  jumpOf,
  operandField,
  submitEndingOf,
} from './refs';
export type { EvaluateForm, LogicInput, LogicState } from './types';
