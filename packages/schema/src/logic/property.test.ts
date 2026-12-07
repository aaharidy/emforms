/**
 * Logic Property Tests (Node + workerd)
 *
 * Random forms and answers from a seeded generator; invariants must hold for every case.
 */

/**
 * External Dependencies
 */
import { describe, expect, it } from 'vitest';

/**
 * Internal Dependencies
 */
import { choice, def, f } from '@/fixtures/forms.fixture';
import type { Answers } from '@/types/entry';
import type { Field } from '@/types/field';
import type { FormDefinition } from '@/types/form';
import type { Condition, LogicRule } from '@/types/logic';
import { evaluateForm } from './evaluate';
import type { LogicState } from './types';

/** Seeded PRNG (mulberry32). */
function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Random helpers over one PRNG. */
function tools(next: () => number) {
  const int = (n: number) => Math.floor(next() * n);
  const pick = <T>(list: readonly T[]): T => list[int(list.length)] as T;
  return { int, pick, chance: (p: number) => next() < p };
}

/** A random answer for a field. */
function answerFor(field: Field, t: ReturnType<typeof tools>): Answers[string] {
  if (field.type === 'core/yes_no') return t.chance(0.5);
  if (field.type === 'core/number' || field.type === 'core/nps') return t.int(11);
  if (field.type === 'core/choice') return t.pick(['o_a', 'o_b']);
  return t.pick(['', 'x', 'hello']);
}

/** A random comparison on an answer field. */
function randomCondition(fields: Field[], t: ReturnType<typeof tools>): Condition {
  const answerable = fields.filter((x) => !['core/page_break', 'core/statement'].includes(x.type));
  const left = t.pick(answerable);
  const value = answerFor(left, t);
  const op = t.pick(['eq', 'neq', 'gt', 'lte', 'filled', 'empty', 'in'] as const);
  const cmp: Condition =
    op === 'filled' || op === 'empty'
      ? { op, left: { field: left.id } }
      : { op, left: { field: left.id }, right: { value: op === 'in' ? [String(value)] : (value as string) } };
  return t.chance(0.2) ? { not: cmp } : t.chance(0.2) ? { any: [cmp, randomConditionLeaf(answerable, t)] } : cmp;
}

/** A filled/empty leaf. */
function randomConditionLeaf(fields: Field[], t: ReturnType<typeof tools>): Condition {
  return { op: t.pick(['filled', 'empty'] as const), left: { field: t.pick(fields).id } };
}

/** A random definition with up to `size` fields and rules. */
function randomForm(
  seed: number,
  size: number,
): { definition: FormDefinition; answers: Answers; t: ReturnType<typeof tools> } {
  const t = tools(rng(seed));
  const types = [
    'core/yes_no',
    'core/number',
    'core/short_text',
    'core/nps',
    'core/page_break',
    'core/statement',
  ] as const;
  const fields: Field[] = [f('core/yes_no', 'q_0')];
  for (let i = 1; i < 2 + t.int(size); i++) {
    const hidden = t.chance(0.3) ? { hiddenByDefault: true } : {};
    fields.push(
      t.chance(0.15) ? choice(`q_${i}`, hidden) : f(t.pick(types), `q_${i}`, { ...hidden, required: t.chance(0.4) }),
    );
  }
  const logic: LogicRule[] = [];
  for (let r = 0; r < t.int(size); r++) {
    const at = t.int(fields.length);
    const kind = t.int(4);
    const target = fields[t.int(fields.length)]?.id ?? 'q_0';
    const then: LogicRule['then'] =
      kind === 0
        ? [{ show: target }]
        : kind === 1
          ? [{ hide: target }]
          : kind === 2
            ? [{ jump: t.chance(0.2) ? 'end' : target }]
            : [{ ending: 'e_alt' }];
    const ruleAt = kind >= 2 && t.chance(0.8) ? { at: fields[at]?.id ?? 'q_0' } : {};
    logic.push({ id: `r_${r}`, ...ruleAt, when: randomCondition(fields, t), then });
  }
  const answers: Answers = {};
  for (const field of fields) if (t.chance(0.7)) answers[field.id] = answerFor(field, t);
  return { definition: def(fields, logic, t.chance(0.5) ? 'classic' : 'conversational'), answers, t };
}

/** Screen (conversational) or page (classic) index of each field. */
function unitsOf(definition: FormDefinition): number[] {
  let page = 0;
  return definition.fields.map((x, i) => {
    if (x.type === 'core/page_break' && i > 0) page += 1;
    return definition.display.mode === 'classic' ? page : i;
  });
}

/** Comparable form of a state. */
function snapshot(s: LogicState): string {
  return JSON.stringify([[...s.visible], [...s.required], [...s.jumps], s.ending, [...s.skipped], s.endsAfter]);
}

const CASES = 300;

describe('evaluateForm properties', () => {
  it('never throws and is deterministic', () => {
    for (let seed = 1; seed <= CASES; seed++) {
      const { definition, answers } = randomForm(seed, 12);
      const a = evaluateForm({ definition, answers });
      const b = evaluateForm({ definition: JSON.parse(JSON.stringify(definition)), answers: { ...answers } });
      expect(snapshot(a), `seed ${seed}`).toBe(snapshot(b));
    }
  });

  it('keeps required ⊆ visible, skipped ∩ visible = ∅ and visible in field order', () => {
    for (let seed = 1; seed <= CASES; seed++) {
      const { definition, answers } = randomForm(seed, 12);
      const s = evaluateForm({ definition, answers });
      const order = definition.fields.map((x) => x.id);
      for (const id of s.required) expect(s.visible.has(id), `seed ${seed}`).toBe(true);
      for (const id of s.skipped) expect(s.visible.has(id), `seed ${seed}`).toBe(false);
      const positions = [...s.visible].map((id) => order.indexOf(id));
      expect(positions, `seed ${seed}`).toEqual([...positions].sort((x, y) => x - y));
    }
  });

  it('only jumps forward from visible questions, and nothing is visible after an early end', () => {
    for (let seed = 1; seed <= CASES; seed++) {
      const { definition, answers } = randomForm(seed, 12);
      const s = evaluateForm({ definition, answers });
      const order = definition.fields.map((x) => x.id);
      for (const [at, target] of s.jumps) {
        expect(s.visible.has(at), `seed ${seed}`).toBe(true);
        if (target !== 'end') expect(order.indexOf(target), `seed ${seed}`).toBeGreaterThan(order.indexOf(at));
      }
      if (s.endsAfter !== null) {
        const unit = unitsOf(definition);
        const cut = unit[order.indexOf(s.endsAfter)] ?? 0;
        for (const id of s.visible) expect(unit[order.indexOf(id)], `seed ${seed}`).toBeLessThanOrEqual(cut);
      }
    }
  });

  it('does not depend on answers of fields that end up not visible', () => {
    for (let seed = 1; seed <= CASES; seed++) {
      const { definition, answers, t } = randomForm(seed, 12);
      const s = evaluateForm({ definition, answers });
      const changed = { ...answers };
      for (const field of definition.fields) if (!s.visible.has(field.id)) changed[field.id] = answerFor(field, t);
      expect(snapshot(evaluateForm({ definition, answers: changed })), `seed ${seed}`).toBe(snapshot(s));
    }
  });

  it('ignores unfinished rules completely', () => {
    for (let seed = 1; seed <= 100; seed++) {
      const { definition, answers } = randomForm(seed, 10);
      const noisy = {
        ...definition,
        logic: [
          ...definition.logic,
          { id: 'r_x', when: { op: 'gt', left: { field: 'q_0' } }, then: [{ hide: 'q_0' }] } as LogicRule,
        ],
      };
      expect(snapshot(evaluateForm({ definition: noisy, answers })), `seed ${seed}`).toBe(
        snapshot(evaluateForm({ definition, answers })),
      );
    }
  });

  it('evaluates a 250-field, 200-rule form fast after the first compile', () => {
    const { definition, answers } = randomForm(42, 250);
    const big = { ...definition, fields: definition.fields.slice(0, 250), logic: definition.logic.slice(0, 200) };
    evaluateForm({ definition: big, answers });
    const start = Date.now();
    for (let i = 0; i < 100; i++) evaluateForm({ definition: big, answers });
    expect((Date.now() - start) / 100).toBeLessThan(5);
  });
});
