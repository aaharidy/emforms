/**
 * Rule Checks: actions, `at` questions, jump direction, cycles
 */

/**
 * Internal Dependencies
 */
import type { Id } from '../ids';
import { compileLogic } from '../logic/compile';
import { conditionFields, isRuleComplete, isRuleOn } from '../logic/refs';
import type { IssuePath } from '../types/issues';
import type { LogicRule } from '../types/logic';
import { checkCondition } from './conditions';
import { type CheckContext, type CheckIssue, issue } from './context';

/** Checks show/hide targets of one action. */
function checkTarget(ctx: CheckContext, target: Id, show: boolean, path: IssuePath): CheckIssue[] {
  const hit = ctx.byId.get(target);
  if (!hit)
    return [issue('draft', path, 'UNKNOWN_TARGET', `Question "${target}" does not exist. Pick another question.`)];
  if (hit.field.type === 'core/page_break')
    return [issue('error', path, 'INVALID_TARGET', 'Page breaks cannot be shown or hidden.')];
  if (show && hit.field.hiddenByDefault !== true) {
    return [
      issue(
        'warning',
        path,
        'SHOW_NOT_HIDDEN',
        `"${target}" is already visible. Turn on "hidden until a rule shows it" or use Hide.`,
      ),
    ];
  }
  return [];
}

/** Checks `at`, the jump target and what the condition may read. */
function checkJump(ctx: CheckContext, rule: LogicRule, target: Id | 'end' | null, path: IssuePath): CheckIssue[] {
  const out: CheckIssue[] = [];
  if (rule.at === undefined) {
    if (target === null) return out;
    return [issue('draft', [...path, 'at'], 'AT_REQUIRED', 'Pick the question after which this jump happens.')];
  }
  const at = ctx.byId.get(rule.at);
  if (!at)
    return [
      issue(
        'draft',
        [...path, 'at'],
        'UNKNOWN_FIELD',
        `Question "${rule.at}" does not exist. Pick the question this rule runs after.`,
      ),
    ];
  if (at.field.type === 'core/page_break')
    return [issue('error', [...path, 'at'], 'INVALID_AT', 'A rule runs after a question, not after a page break.')];
  for (const id of conditionFields(rule.when)) {
    const read = ctx.byId.get(id);
    if (read && read.index > at.index) {
      out.push(
        issue(
          'draft',
          [...path, 'when'],
          'JUMP_READS_LATER_FIELD',
          `"${id}" comes after "${rule.at}", so it has no answer yet when this rule runs.`,
        ),
      );
    }
  }
  if (target === null || target === 'end') return out;
  const to = ctx.byId.get(target);
  if (!to)
    return [
      ...out,
      issue('draft', path, 'UNKNOWN_TARGET', `Question "${target}" does not exist. Pick another question.`),
    ];
  if (to.index <= at.index) {
    out.push(issue('draft', path, 'JUMP_BACKWARD', `Jumps go forward only: "${target}" must come after "${rule.at}".`));
  } else if (ctx.def.display.mode === 'classic' && pageOf(ctx, to.index) === pageOf(ctx, at.index)) {
    out.push(
      issue(
        'warning',
        path,
        'JUMP_SAME_PAGE',
        `"${target}" is on the same page as "${rule.at}"; in classic mode this jump does nothing.`,
      ),
    );
  }
  return out;
}

/** Page index of a field position in classic mode. */
function pageOf(ctx: CheckContext, index: number): number {
  return ctx.def.fields.slice(1, index + 1).filter((f) => f.type === 'core/page_break').length;
}

/** Checks one rule. */
function checkRule(ctx: CheckContext, rule: LogicRule, i: number): CheckIssue[] {
  const path: IssuePath = ['logic', i];
  const out = checkCondition(ctx, rule.when, [...path, 'when']);
  if (rule.then.length === 0)
    out.push(
      issue(
        'draft',
        [...path, 'then'],
        'RULE_INCOMPLETE',
        'This rule has no action. Add Show, Hide, Jump to or Go to ending.',
      ),
    );
  let jumpTarget: Id | 'end' | null = null;
  let jumps = 0;
  const shown = new Set<Id>();
  const hidden = new Set<Id>();
  rule.then.forEach((action, a) => {
    const ap: IssuePath = [...path, 'then', a];
    if ('show' in action || 'hide' in action) {
      const target = 'show' in action ? action.show : action.hide;
      const isShow = 'show' in action;
      (isShow ? shown : hidden).add(target);
      if ((isShow ? hidden : shown).has(target))
        out.push(issue('error', ap, 'CONFLICTING_ACTIONS', `This rule both shows and hides "${target}".`));
      out.push(...checkTarget(ctx, target, isShow, ap));
    } else if ('jump' in action) {
      jumps += 1;
      jumpTarget = action.jump;
      out.push(...checkJump(ctx, rule, action.jump, ap));
    } else if ('ending' in action) {
      jumps += 1;
      if (!ctx.endingIds.has(action.ending))
        out.push(issue('draft', ap, 'UNKNOWN_ENDING', `Ending "${action.ending}" does not exist.`));
      if (rule.at !== undefined) out.push(...checkJump(ctx, rule, 'end', ap));
    }
  });
  if (jumps > 1)
    out.push(
      issue(
        'error',
        [...path, 'then'],
        'MULTIPLE_JUMPS',
        'A rule can have one Jump to or Go to ending. Split it into two rules.',
      ),
    );
  if (jumpTarget === null && rule.at !== undefined && !rule.then.some((a) => 'ending' in a)) {
    out.push(issue('warning', [...path, 'at'], 'AT_UNUSED', '"at" is only used by Jump to and Go to ending.'));
  }
  return out;
}

/** Checks every rule, then looks for dependency cycles among finished rules. */
export function checkRules(ctx: CheckContext): CheckIssue[] {
  // A switched-off rule never runs, so its unfinished parts only inform.
  const out = ctx.def.logic.flatMap((rule, i) =>
    checkRule(ctx, rule, i).map((x) =>
      isRuleOn(rule) || x.level !== 'draft' ? x : { ...x, level: 'warning' as const },
    ),
  );
  const cycle = compileLogic(ctx.def).cycle;
  if (cycle.length > 0) {
    const rules = ctx.def.logic.flatMap((r, i) => (isRuleOn(r) && isRuleComplete(r) && touches(r, cycle) ? [i] : []));
    out.push(
      issue(
        'draft',
        ['logic', rules[0] ?? 0],
        'LOGIC_CYCLE',
        `These questions depend on each other in a loop: ${cycle.join(', ')}. Change a rule so one does not depend on the other.`,
      ),
    );
  }
  return out;
}

/** True when a rule reads or targets a field in the list. */
function touches(rule: LogicRule, ids: readonly Id[]): boolean {
  const targets = rule.then.flatMap((a) => ('show' in a ? [a.show] : 'hide' in a ? [a.hide] : []));
  return [...conditionFields(rule.when), ...targets, ...(rule.at ? [rule.at] : [])].some((id) => ids.includes(id));
}
