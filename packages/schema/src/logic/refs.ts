/**
 * Condition References
 *
 * Walks condition trees: which fields they read, whether they are finished, how deep they go.
 */

/**
 * Internal Dependencies
 */
import type { Id } from '../ids';
import { MAX_CONDITION_DEPTH } from '../limits';
import {
  LOGIC_OPS,
  type Comparison,
  type Condition,
  type LogicAction,
  type LogicRule,
  type Operand,
} from '../types/logic';
import { UNARY_OPS } from './operators';

/** True when the node is a comparison (not a group). */
export function isComparison(node: Condition): node is Comparison {
  return typeof node === 'object' && node !== null && 'op' in node;
}

/** Field id an operand reads, or null. */
export function operandField(operand: Operand | undefined): Id | null {
  return operand && typeof operand === 'object' && 'field' in operand && typeof operand.field === 'string'
    ? operand.field
    : null;
}

/** True when an operand has one usable shape. */
function isOperand(operand: unknown): operand is Operand {
  if (typeof operand !== 'object' || operand === null) return false;
  if ('field' in operand) return typeof operand.field === 'string' && operand.field !== '';
  if ('var' in operand) return typeof operand.var === 'string' && operand.var !== '';
  if ('value' in operand) {
    const v = operand.value;
    return (
      ['string', 'number', 'boolean'].includes(typeof v) || (Array.isArray(v) && v.every((x) => typeof x === 'string'))
    );
  }
  return false;
}

/** Field ids read by a condition, in first-seen order (both sides of every comparison). */
export function conditionFields(condition: Condition, depth = 0, out: Id[] = []): Id[] {
  if (depth > MAX_CONDITION_DEPTH || typeof condition !== 'object' || condition === null) return out;
  if ('all' in condition) for (const c of condition.all ?? []) conditionFields(c, depth + 1, out);
  else if ('any' in condition) for (const c of condition.any ?? []) conditionFields(c, depth + 1, out);
  else if ('not' in condition) conditionFields(condition.not, depth + 1, out);
  else if (isComparison(condition)) {
    for (const side of [condition.left, condition.right]) {
      const id = operandField(side);
      if (id !== null && !out.includes(id)) out.push(id);
    }
  }
  return out;
}

/** Nesting depth of a condition (a lone comparison is 1). */
export function conditionDepth(condition: Condition): number {
  if (typeof condition !== 'object' || condition === null) return 0;
  if ('all' in condition) return 1 + Math.max(0, ...(condition.all ?? []).map(conditionDepth));
  if ('any' in condition) return 1 + Math.max(0, ...(condition.any ?? []).map(conditionDepth));
  if ('not' in condition) return 1 + conditionDepth(condition.not);
  return 1;
}

/** True when a comparison has a known operator, a left operand, and a right operand when the operator needs one. */
export function isComparisonComplete(node: Comparison): boolean {
  if (!(LOGIC_OPS as readonly string[]).includes(node.op) || !isOperand(node.left)) return false;
  return UNARY_OPS.includes(node.op) || isOperand(node.right);
}

/** True when every comparison in the tree is finished and the tree is not too deep. */
export function isConditionComplete(condition: Condition, depth = 1): boolean {
  if (depth > MAX_CONDITION_DEPTH || typeof condition !== 'object' || condition === null) return false;
  if ('all' in condition)
    return Array.isArray(condition.all) && condition.all.every((c) => isConditionComplete(c, depth + 1));
  if ('any' in condition)
    return Array.isArray(condition.any) && condition.any.every((c) => isConditionComplete(c, depth + 1));
  if ('not' in condition) return isConditionComplete(condition.not, depth + 1);
  return isComparison(condition) && isComparisonComplete(condition);
}

/** True when an action names a target. */
function isActionComplete(action: LogicAction): boolean {
  if (typeof action !== 'object' || action === null) return false;
  if ('show' in action) return typeof action.show === 'string' && action.show !== '';
  if ('hide' in action) return typeof action.hide === 'string' && action.hide !== '';
  if ('jump' in action) return typeof action.jump === 'string' && action.jump !== '';
  if ('ending' in action) return typeof action.ending === 'string' && action.ending !== '';
  return false;
}

/** True unless the rule is switched off (`enabled: false`). */
export function isRuleOn(rule: Pick<LogicRule, 'enabled'>): boolean {
  return rule.enabled !== false;
}

/** True when a rule can run: finished condition and at least one finished action ("Not finished" rules are skipped). */
export function isRuleComplete(rule: LogicRule): boolean {
  return (
    Array.isArray(rule.then) &&
    rule.then.length > 0 &&
    rule.then.every(isActionComplete) &&
    isConditionComplete(rule.when)
  );
}

/** First jump-like action of a rule: `{ target, ending }`, or null for show/hide-only rules. */
export function jumpOf(rule: LogicRule): { target: Id | 'end'; ending: Id | null } | null {
  for (const action of rule.then ?? []) {
    if ('jump' in action) return { target: action.jump, ending: null };
    if ('ending' in action && rule.at !== undefined) return { target: 'end', ending: action.ending };
  }
  return null;
}

/** Ending picked by a rule without `at` (checked at submit), or null. */
export function submitEndingOf(rule: LogicRule): Id | null {
  if (rule.at !== undefined) return null;
  for (const action of rule.then ?? []) if ('ending' in action) return action.ending;
  return null;
}
