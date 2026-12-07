/**
 * Rule Model
 *
 * Small pure helpers between the logic AST and the rule editor.
 */

/**
 * Internal Dependencies
 */
import type { Condition, LogicAction } from '@emforms/schema';

/** Action kinds. */
export type ActionKind = 'show' | 'hide' | 'jump' | 'ending';

/** Flattens a condition to a match mode and a list of comparisons (nested groups stay as they are). */
export function toGroup(c: Condition): { mode: 'all' | 'any'; items: Condition[] } {
  if ('all' in c) return { mode: 'all', items: c.all };
  if ('any' in c) return { mode: 'any', items: c.any };
  return { mode: 'all', items: [c] };
}

/** Kind and target of an action. */
export function actionParts(a: LogicAction): { kind: ActionKind; target: string } {
  if ('show' in a) return { kind: 'show', target: a.show };
  if ('hide' in a) return { kind: 'hide', target: a.hide };
  if ('jump' in a) return { kind: 'jump', target: a.jump };
  return { kind: 'ending', target: a.ending };
}

/** Builds an action. */
export function makeAction(kind: ActionKind, target: string): LogicAction {
  if (kind === 'show') return { show: target };
  if (kind === 'hide') return { hide: target };
  if (kind === 'jump') return { jump: target };
  return { ending: target };
}
