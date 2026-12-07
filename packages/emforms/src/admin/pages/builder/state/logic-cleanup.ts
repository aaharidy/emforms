/**
 * Logic Cleanup
 *
 * Pure helpers the reducer uses when a question or a rule goes away: drop what pointed at it, and show questions that
 * no rule can show any more (Typeform and Gravity Forms do the same; a hidden required question must never vanish).
 */

/**
 * Internal Dependencies
 */
import type { Condition, Field, LogicAction, LogicRule } from '@emforms/schema';

/** True when an operand reads field `id`. */
function readsField(operand: unknown, id: string): boolean {
  return typeof operand === 'object' && operand !== null && 'field' in operand && operand.field === id;
}

/** A condition without the comparisons that read `id`; null when nothing is left. */
function dropFromCondition(c: Condition, id: string): Condition | null {
  if ('all' in c || 'any' in c) {
    const list = 'all' in c ? c.all : c.any;
    const kept = list.map((x) => dropFromCondition(x, id)).filter((x): x is Condition => x !== null);
    if (kept.length === 0) return null;
    return 'all' in c ? { all: kept } : { any: kept };
  }
  if ('not' in c) {
    const inner = dropFromCondition(c.not, id);
    return inner ? { not: inner } : null;
  }
  return readsField(c.left, id) || readsField(c.right, id) ? null : c;
}

/** Target of an action. */
function targetOf(a: LogicAction): string {
  if ('show' in a) return a.show;
  if ('hide' in a) return a.hide;
  if ('jump' in a) return a.jump;
  return a.ending;
}

/** A rule without what pointed at field `id`; null when the rule can no longer do anything. */
export function ruleWithout(rule: LogicRule, id: string): LogicRule | null {
  if (rule.at === id) return null;
  const when = dropFromCondition(rule.when, id);
  const then = rule.then.filter((a) => targetOf(a) !== id);
  if (!when || then.length === 0) return null;
  return { ...rule, when, then };
}

/** What deleting field `id` does to the rules. */
export interface LogicAfterRemove {
  /** The new rule list. */
  logic: LogicRule[];
  /** Rules that changed (old copies). */
  changed: number;
  /** Rules that were deleted. */
  removed: number;
}

/** Drops every use of field `id` from the rules; rules left with no condition, action or anchor are deleted. */
export function logicWithout(rules: readonly LogicRule[], id: string): LogicAfterRemove {
  let changed = 0;
  let removed = 0;
  const logic: LogicRule[] = [];
  for (const r of rules) {
    const next = ruleWithout(r, id);
    if (!next) removed += 1;
    else {
      if (JSON.stringify(next) !== JSON.stringify(r)) changed += 1;
      logic.push(next);
    }
  }
  return { logic, changed, removed };
}

/** Field ids some rule shows. */
export function shownByRules(rules: readonly LogicRule[]): Set<string> {
  const out = new Set<string>();
  for (const r of rules) for (const a of r.then) if ('show' in a && a.show) out.add(a.show);
  return out;
}

/** Ids of fields that are hidden until a rule shows them, while no rule does. */
export function strandedHidden(fields: readonly Field[], rules: readonly LogicRule[]): string[] {
  const shown = shownByRules(rules);
  return fields.filter((f) => f.hiddenByDefault === true && !shown.has(f.id)).map((f) => f.id);
}

/** Turns "hidden until a rule shows it" off for fields that only `before` could show and `after` cannot. */
export function unhideOrphans(
  fields: readonly Field[],
  before: readonly LogicRule[],
  after: readonly LogicRule[],
): { fields: Field[]; unhidden: string[] } {
  const was = shownByRules(before);
  const now = shownByRules(after);
  const unhidden = fields.filter((f) => f.hiddenByDefault === true && was.has(f.id) && !now.has(f.id)).map((f) => f.id);
  if (!unhidden.length) return { fields: [...fields], unhidden };
  return {
    fields: fields.map((f) => {
      if (!unhidden.includes(f.id)) return f;
      const { hiddenByDefault: _off, ...rest } = f;
      return rest as Field;
    }),
    unhidden,
  };
}
