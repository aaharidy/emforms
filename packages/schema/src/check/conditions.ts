/**
 * Condition Checks: references, operators per type, literal values
 */

/**
 * Internal Dependencies
 */
import { OTHER_PREFIX } from '../fields/catalog';
import type { ChoiceSettings } from '../fields/choice';
import { isIsoDate, isIsoLocalDateTime } from '../answers/formats';
import { MAX_CONDITION_CHILDREN, MAX_CONDITION_DEPTH } from '../limits';
import { toNumber, UNARY_OPS } from '../logic/operators';
import { OPERATORS_BY_KIND } from '../logic/operators-by-type';
import { isComparison, isComparisonComplete, operandField } from '../logic/refs';
import type { IssuePath } from '../types/issues';
import type { Comparison, Condition, LiteralValue } from '../types/logic';
import type { Field } from '../types/field';
import { type CheckContext, type CheckIssue, issue } from './context';

/** Checks a literal against the left field (option ids, numbers, booleans, dates). */
function checkLiteral(ctx: CheckContext, left: Field, value: LiteralValue, path: IssuePath): CheckIssue[] {
  const kind = ctx.kindOf(left);
  const values = Array.isArray(value) ? value : [value];
  if (kind === 'choice') {
    const ids = new Set(((left.settings as Partial<ChoiceSettings>).options ?? []).map((o) => o.id));
    const bad = values.find((v) => typeof v !== 'string' || (!ids.has(v) && !v.startsWith(OTHER_PREFIX)));
    return bad === undefined
      ? []
      : [
          issue(
            'draft',
            path,
            'OPTION_NOT_FOUND',
            `"${String(bad)}" is not an option of "${left.id}". Pick one of its options.`,
          ),
        ];
  }
  if (kind === 'number' && values.some((v) => toNumber(v) === null)) {
    return [issue('draft', path, 'INVALID_VALUE', `"${left.id}" holds numbers; compare it with a number.`)];
  }
  if (kind === 'boolean' && values.some((v) => typeof v !== 'boolean')) {
    return [issue('draft', path, 'INVALID_VALUE', `"${left.id}" is yes/no; compare it with true or false.`)];
  }
  if (kind === 'date' && values.some((v) => typeof v !== 'string' || !(isIsoDate(v) || isIsoLocalDateTime(v)))) {
    return [issue('draft', path, 'INVALID_VALUE', `"${left.id}" is a date; use YYYY-MM-DD.`)];
  }
  return [];
}

/** Checks one comparison. */
function checkComparison(ctx: CheckContext, node: Comparison, path: IssuePath): CheckIssue[] {
  if (!isComparisonComplete(node)) {
    return [
      issue(
        'draft',
        path,
        'RULE_INCOMPLETE',
        'This condition is not finished (pick a question, a comparison and a value). It is skipped until then.',
      ),
    ];
  }
  const out: CheckIssue[] = [];
  let leftField: Field | undefined;
  for (const side of ['left', 'right'] as const) {
    const id = operandField(node[side]);
    if (id === null) continue;
    const hit = ctx.byId.get(id);
    if (!hit) {
      out.push(
        issue(
          'draft',
          [...path, side, 'field'],
          'UNKNOWN_FIELD',
          `Question "${id}" does not exist. Pick another question or remove the condition.`,
        ),
      );
      continue;
    }
    if (ctx.kindOf(hit.field) === 'none') {
      out.push(
        issue(
          'draft',
          [...path, side, 'field'],
          'FIELD_HAS_NO_ANSWER',
          `"${id}" takes no answer, so it cannot be compared.`,
        ),
      );
      continue;
    }
    if (side === 'left') leftField = hit.field;
  }
  if (leftField) {
    const allowed = OPERATORS_BY_KIND[ctx.kindOf(leftField)];
    if (!allowed.includes(node.op)) {
      out.push(
        issue(
          'draft',
          [...path, 'op'],
          'INVALID_OPERATOR',
          `"${node.op}" does not work with "${leftField.id}". Use one of: ${allowed.join(', ')}.`,
        ),
      );
    } else if (!UNARY_OPS.includes(node.op) && node.right && 'value' in node.right) {
      out.push(...checkLiteral(ctx, leftField, node.right.value, [...path, 'right', 'value']));
    }
  }
  return out;
}

/** Checks a condition tree: depth, group sizes and every comparison. */
export function checkCondition(ctx: CheckContext, node: Condition, path: IssuePath, depth = 1): CheckIssue[] {
  if (depth > MAX_CONDITION_DEPTH) {
    return [issue('error', path, 'CONDITION_TOO_DEEP', `Conditions can nest at most ${MAX_CONDITION_DEPTH} levels.`)];
  }
  if ('all' in node || 'any' in node) {
    const key = 'all' in node ? 'all' : 'any';
    const children = ('all' in node ? node.all : node.any) ?? [];
    const out: CheckIssue[] = [];
    if (children.length > MAX_CONDITION_CHILDREN) {
      out.push(
        issue(
          'error',
          [...path, key],
          'TOO_MANY_CONDITIONS',
          `A group holds at most ${MAX_CONDITION_CHILDREN} conditions.`,
        ),
      );
    }
    children.forEach((c, i) => {
      out.push(...checkCondition(ctx, c, [...path, key, i], depth + 1));
    });
    return out;
  }
  if ('not' in node) return checkCondition(ctx, node.not, [...path, 'not'], depth + 1);
  return isComparison(node)
    ? checkComparison(ctx, node, path)
    : [issue('error', path, 'INVALID_CONDITION', 'Unknown condition shape.')];
}
