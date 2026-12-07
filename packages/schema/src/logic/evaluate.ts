/**
 * Form Logic Evaluation
 *
 * One pass over the compiled plan. A field is active when show/hide leaves it shown and no fired jump skips it.
 * Hidden and skipped fields read as empty, so their answers never drive other rules.
 */

/**
 * Internal Dependencies
 */
import { takesAnswer } from '../fields/catalog';
import type { Id } from '../ids';
import type { AnswerValue, Answers } from '../types/entry';
import { compileLogic, type JumpEffect, type LogicPlan } from './compile';
import { type ConditionReader, evaluateCondition } from './condition';
import type { LogicInput, LogicState } from './types';

/** Evaluates visibility, required fields, jumps and the ending. Pure; O(fields + rules) after the first call. */
export function evaluateForm(input: LogicInput): LogicState {
  const plan = compileLogic(input.definition);
  const fields = plan.fields;
  const definition = input.definition;
  const active = new Array<boolean | undefined>(fields.length);
  const skippedAt = new Array<boolean>(fields.length).fill(false);
  const effective: Answers = {};
  const fired = new Map<number, JumpEffect | null>();
  const answers = input.answers ?? {};

  const reader: ConditionReader = {
    /** Effective answer: null unless the field is active. */
    field(id: Id): AnswerValue | undefined {
      const p = plan.position.get(id);
      return p !== undefined && active[p] === true ? (answers[id] ?? null) : null;
    },
    variable: (name) => (input.resolveVar ? input.resolveVar(name, effective) : null),
  };
  /** True when a runnable rule's condition holds now. */
  const holds = (rule: number): boolean => {
    const r = definition.logic[rule];
    return plan.runnable[rule] === true && r !== undefined && evaluateCondition(r.when, reader);
  };
  /** First holding jump after `at` (memoised per evaluation). */
  const firedAt = (at: number): JumpEffect | null => {
    if (!fired.has(at)) fired.set(at, (plan.jumps.get(at) ?? []).find((j) => holds(j.rule)) ?? null);
    return fired.get(at) ?? null;
  };

  for (const p of plan.order) {
    const f = fields[p];
    if (!f) continue;
    let shown = f.hiddenByDefault !== true;
    for (const effect of plan.visibility[p] ?? []) if (holds(effect.rule)) shown = effect.show;
    const skipped = (plan.coveredBy[p] ?? []).some((at) => active[at] === true && firedAt(at)?.skips.has(p) === true);
    skippedAt[p] = skipped;
    active[p] = shown && !skipped;
    if (active[p] && Object.hasOwn(answers, f.id)) effective[f.id] = answers[f.id] ?? null;
  }
  return collect(plan, active, skippedAt, firedAt, holds, input);
}

/** Builds the state from the per-position results. */
function collect(
  plan: LogicPlan,
  active: ReadonlyArray<boolean | undefined>,
  skippedAt: readonly boolean[],
  firedAt: (at: number) => JumpEffect | null,
  holds: (rule: number) => boolean,
  input: LogicInput,
): LogicState {
  const visible = new Set<Id>();
  const required = new Set<Id>();
  const skipped = new Set<Id>();
  const jumps = new Map<Id, Id | 'end'>();
  plan.fields.forEach((f, p) => {
    if (skippedAt[p]) skipped.add(f.id);
    if (active[p] !== true) return;
    visible.add(f.id);
    if (f.required === true && takesAnswer(f.type) && f.type !== 'core/hidden') required.add(f.id);
  });
  let endsAfter: Id | null = null;
  let ending: Id | null = null;
  const ats = [...plan.jumps.keys()].sort((a, b) => a - b);
  for (const at of ats) {
    const f = plan.fields[at];
    if (!f || active[at] !== true) continue;
    const jump = firedAt(at);
    if (!jump) continue;
    jumps.set(f.id, jump.target);
    if (jump.target === 'end' && endsAfter === null) {
      endsAfter = f.id;
      ending = jump.ending;
    }
  }
  if (ending === null) ending = plan.submitEndings.find((e) => holds(e.rule))?.ending ?? null;
  if (ending !== null && !(input.definition.endings ?? []).some((e) => e.id === ending)) ending = null;
  return { visible, required, jumps, ending, skipped, endsAfter };
}
