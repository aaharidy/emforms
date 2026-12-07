/**
 * Logic Plan
 *
 * Turns a definition into a dependency-ordered plan once (cached per definition object),
 * so each evaluation is one linear pass. Also finds dependency cycles.
 */

/**
 * Internal Dependencies
 */
import type { Id } from '../ids';
import type { FormDefinition } from '../types/form';
import type { Field } from '../types/field';
import type { LogicRule } from '../types/logic';
import { conditionFields, isRuleComplete, isRuleOn, jumpOf, submitEndingOf } from './refs';

/** One show/hide effect on a field. */
export interface VisibilityEffect {
  /** Rule index in `definition.logic`. */
  rule: number;
  /** true = show, false = hide. */
  show: boolean;
}

/** One jump-like rule checked after question `at`. */
export interface JumpEffect {
  /** Rule index. */
  rule: number;
  /** Target field id or `end`. */
  target: Id | 'end';
  /** Ending picked when the form ends here. */
  ending: Id | null;
  /** Field positions this jump skips when it fires. */
  skips: ReadonlySet<number>;
}

/** Compiled plan of one definition. */
export interface LogicPlan {
  /** Fields in order. */
  fields: readonly Field[];
  /** Position of each field id. */
  position: ReadonlyMap<Id, number>;
  /** Unit (screen in conversational, page in classic) of each position. */
  unit: readonly number[];
  /** Rules that can run (unfinished ones are skipped). */
  runnable: readonly boolean[];
  /** Show/hide effects per position, in rule order. */
  visibility: ReadonlyArray<readonly VisibilityEffect[]>;
  /** Jump rules per `at` position, in rule order. */
  jumps: ReadonlyMap<number, readonly JumpEffect[]>;
  /** `at` positions whose jumps may skip each position. */
  coveredBy: ReadonlyArray<readonly number[]>;
  /** Rules picking an ending at submit (no `at`), in rule order. */
  submitEndings: ReadonlyArray<{ rule: number; ending: Id }>;
  /** Positions in evaluation order (dependencies first). */
  order: readonly number[];
  /** Field ids caught in a dependency cycle (evaluated best-effort in field order). */
  cycle: readonly Id[];
}

/** Plans by definition object (definitions are treated as immutable). */
const cache = new WeakMap<FormDefinition, LogicPlan>();

/** Returns the cached plan of a definition, compiling it on first use. */
export function compileLogic(definition: FormDefinition): LogicPlan {
  const hit = cache.get(definition);
  if (hit) return hit;
  const plan = buildPlan(definition);
  cache.set(definition, plan);
  return plan;
}

/** Unit index per position: one per field (conversational) or one per page (classic). */
function unitsOf(fields: readonly Field[], classic: boolean): number[] {
  let page = 0;
  return fields.map((f, i) => {
    if (f.type === 'core/page_break' && i > 0) page += 1;
    return classic ? page : i;
  });
}

/** Position a jump rule runs after: `at`, else the last field its condition reads. */
export function atPosition(rule: LogicRule, position: ReadonlyMap<Id, number>): number | null {
  if (rule.at !== undefined) return position.get(rule.at) ?? null;
  const read = conditionFields(rule.when)
    .map((id) => position.get(id))
    .filter((p): p is number => p !== undefined);
  return read.length > 0 ? Math.max(...read) : null;
}

/** Builds the plan. */
function buildPlan(definition: FormDefinition): LogicPlan {
  const fields = definition.fields ?? [];
  const rules = definition.logic ?? [];
  const position = new Map<Id, number>();
  fields.forEach((f, i) => {
    if (!position.has(f.id)) position.set(f.id, i);
  });
  const unit = unitsOf(fields, definition.display?.mode === 'classic');
  const runnable = rules.map((r) => isRuleOn(r) && isRuleComplete(r));
  const visibility: VisibilityEffect[][] = fields.map(() => []);
  const deps: Set<number>[] = fields.map(() => new Set());
  const jumps = new Map<number, JumpEffect[]>();
  const submitEndings: Array<{ rule: number; ending: Id }> = [];
  const readsOf = rules.map((r) => conditionFields(r.when).flatMap((id) => position.get(id) ?? []));

  rules.forEach((rule, r) => {
    if (!runnable[r]) return;
    for (const action of rule.then) {
      const target = 'show' in action ? action.show : 'hide' in action ? action.hide : null;
      const p = target === null ? undefined : position.get(target);
      if (p === undefined) continue;
      visibility[p]?.push({ rule: r, show: 'show' in action });
      for (const d of readsOf[r] ?? []) deps[p]?.add(d);
    }
    const ending = submitEndingOf(rule);
    if (ending !== null) submitEndings.push({ rule: r, ending });
    const jump = jumpOf(rule);
    const at = jump ? atPosition(rule, position) : null;
    if (!jump || at === null) return;
    const to = jump.target === 'end' ? Number.POSITIVE_INFINITY : (unit[position.get(jump.target) ?? -1] ?? -1);
    if (jump.target !== 'end' && !position.has(jump.target)) return;
    if (to <= (unit[at] ?? 0)) return;
    const skips = new Set<number>();
    const from = unit[at] ?? 0;
    unit.forEach((u, i) => {
      if (u > from && u < to) skips.add(i);
    });
    const list = jumps.get(at) ?? [];
    list.push({ rule: r, target: jump.target, ending: jump.ending, skips });
    jumps.set(at, list);
  });

  const coveredBy: number[][] = fields.map(() => []);
  for (const [at, list] of jumps) {
    const reads = new Set<number>([at, ...list.flatMap((j) => readsOf[j.rule] ?? [])]);
    for (const j of list) {
      for (const p of j.skips) {
        if (!coveredBy[p]?.includes(at)) coveredBy[p]?.push(at);
        for (const d of reads) deps[p]?.add(d);
      }
    }
  }
  const { order, cyclic } = topoOrder(deps);
  return {
    fields,
    position,
    unit,
    runnable,
    visibility,
    jumps,
    coveredBy,
    submitEndings,
    order,
    cycle: cyclic.map((p) => fields[p]?.id ?? '').filter((id) => id !== ''),
  };
}

/** Kahn's algorithm, lowest position first; nodes left over form cycles and go last in field order. */
export function topoOrder(deps: ReadonlyArray<ReadonlySet<number>>): { order: number[]; cyclic: number[] } {
  const n = deps.length;
  const indegree = deps.map((d) => d.size);
  const users: number[][] = deps.map(() => []);
  deps.forEach((d, p) => {
    for (const q of d) users[q]?.push(p);
  });
  const ready = indegree.flatMap((d, p) => (d === 0 ? [p] : []));
  const order: number[] = [];
  const done = new Array<boolean>(n).fill(false);
  while (ready.length > 0) {
    ready.sort((a, b) => a - b);
    const p = ready.shift() as number;
    order.push(p);
    done[p] = true;
    for (const u of users[p] ?? []) {
      indegree[u] = (indegree[u] ?? 1) - 1;
      if (indegree[u] === 0) ready.push(u);
    }
  }
  const left = done.flatMap((d, p) => (d ? [] : [p]));
  const cyclic = left.filter((p) => reachesItself(p, deps, done));
  return { order: [...order, ...left], cyclic };
}

/** True when `start` depends on itself through nodes not yet ordered. */
function reachesItself(start: number, deps: ReadonlyArray<ReadonlySet<number>>, done: readonly boolean[]): boolean {
  const seen = new Set<number>();
  const stack = [...(deps[start] ?? [])];
  while (stack.length > 0) {
    const p = stack.pop() as number;
    if (p === start) return true;
    if (seen.has(p) || done[p]) continue;
    seen.add(p);
    stack.push(...(deps[p] ?? []));
  }
  return false;
}
