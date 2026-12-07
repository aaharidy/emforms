/**
 * Logic Evaluator Tests (Node + workerd)
 */

/**
 * External Dependencies
 */
import { describe, expect, it } from 'vitest';

/**
 * Internal Dependencies
 */
import { choice, def, f } from '@/fixtures/forms.fixture';
import type { LogicRule } from '@/types/logic';
import { evaluateForm } from './evaluate';

/** Rule shorthand. */
function rule(id: string, when: LogicRule['when'], then: LogicRule['then'], at?: string): LogicRule {
  return at === undefined ? { id, when, then } : { id, at, when, then };
}

describe('evaluateForm', () => {
  it('shows every field and nothing else when there is no logic', () => {
    const s = evaluateForm({
      definition: def([f('core/short_text', 'q_a'), f('core/email', 'q_b', { required: true })]),
      answers: {},
    });
    expect([...s.visible]).toEqual(['q_a', 'q_b']);
    expect([...s.required]).toEqual(['q_b']);
    expect(s.jumps.size).toBe(0);
    expect(s.ending).toBeNull();
    expect(s.endsAfter).toBeNull();
  });

  it('skips a switched-off rule', () => {
    const on = rule('r_1', { op: 'eq', left: { field: 'q_role' }, right: { value: 'o_b' } }, [{ show: 'q_site' }]);
    const d = def([choice('q_role'), f('core/url', 'q_site', { hiddenByDefault: true })], [{ ...on, enabled: false }]);
    expect(evaluateForm({ definition: d, answers: { q_role: 'o_b' } }).visible.has('q_site')).toBe(false);
    const live = def(
      [choice('q_role'), f('core/url', 'q_site', { hiddenByDefault: true })],
      [{ ...on, enabled: true }],
    );
    expect(evaluateForm({ definition: live, answers: { q_role: 'o_b' } }).visible.has('q_site')).toBe(true);
  });

  it('shows a hidden field when its rule holds and hides it again when it stops holding', () => {
    const d = def(
      [choice('q_role'), f('core/url', 'q_site', { hiddenByDefault: true, required: true })],
      [rule('r_1', { op: 'eq', left: { field: 'q_role' }, right: { value: 'o_b' } }, [{ show: 'q_site' }])],
    );
    expect(evaluateForm({ definition: d, answers: { q_role: 'o_a' } }).visible.has('q_site')).toBe(false);
    const on = evaluateForm({ definition: d, answers: { q_role: 'o_b' } });
    expect(on.visible.has('q_site')).toBe(true);
    expect(on.required.has('q_site')).toBe(true);
  });

  it('lets the last holding rule win for one target', () => {
    const d = def(
      [f('core/number', 'q_n'), f('core/short_text', 'q_t')],
      [
        rule('r_hide', { op: 'gt', left: { field: 'q_n' }, right: { value: 1 } }, [{ hide: 'q_t' }]),
        rule('r_show', { op: 'gt', left: { field: 'q_n' }, right: { value: 5 } }, [{ show: 'q_t' }]),
      ],
    );
    expect(evaluateForm({ definition: d, answers: { q_n: 3 } }).visible.has('q_t')).toBe(false);
    expect(evaluateForm({ definition: d, answers: { q_n: 9 } }).visible.has('q_t')).toBe(true);
  });

  it('treats answers of hidden fields as empty, so chained rules collapse', () => {
    const d = def(
      [
        f('core/yes_no', 'q_a'),
        f('core/yes_no', 'q_b', { hiddenByDefault: true }),
        f('core/short_text', 'q_c', { hiddenByDefault: true }),
      ],
      [
        rule('r_b', { op: 'eq', left: { field: 'q_a' }, right: { value: true } }, [{ show: 'q_b' }]),
        rule('r_c', { op: 'eq', left: { field: 'q_b' }, right: { value: true } }, [{ show: 'q_c' }]),
      ],
    );
    expect([...evaluateForm({ definition: d, answers: { q_a: true, q_b: true } }).visible]).toEqual([
      'q_a',
      'q_b',
      'q_c',
    ]);
    expect([...evaluateForm({ definition: d, answers: { q_a: false, q_b: true } }).visible]).toEqual(['q_a']);
  });

  it('orders by dependency, not by field order (a rule may read a later field)', () => {
    const d = def(
      [f('core/short_text', 'q_first', { hiddenByDefault: true }), f('core/yes_no', 'q_late')],
      [rule('r', { op: 'eq', left: { field: 'q_late' }, right: { value: true } }, [{ show: 'q_first' }])],
    );
    expect(evaluateForm({ definition: d, answers: { q_late: true } }).visible.has('q_first')).toBe(true);
  });

  it('jumps after question `at` in conversational mode and skips the fields between', () => {
    const d = def(
      [
        f('core/yes_no', 'q_a'),
        f('core/short_text', 'q_b', { required: true }),
        f('core/short_text', 'q_c'),
        f('core/short_text', 'q_d'),
      ],
      [rule('r_j', { op: 'eq', left: { field: 'q_a' }, right: { value: false } }, [{ jump: 'q_d' }], 'q_a')],
    );
    const s = evaluateForm({ definition: d, answers: { q_a: false, q_b: 'kept?' } });
    expect([...s.visible]).toEqual(['q_a', 'q_d']);
    expect([...s.skipped]).toEqual(['q_b', 'q_c']);
    expect(s.required.has('q_b')).toBe(false);
    expect(s.jumps.get('q_a')).toBe('q_d');
    const off = evaluateForm({ definition: d, answers: { q_a: true } });
    expect(off.skipped.size).toBe(0);
    expect(off.jumps.size).toBe(0);
  });

  it('jumps by page in classic mode', () => {
    const d = def(
      [
        f('core/yes_no', 'q_a'),
        f('core/short_text', 'q_same'),
        f('core/page_break', 'p_2'),
        f('core/short_text', 'q_p2'),
        f('core/page_break', 'p_3'),
        f('core/short_text', 'q_p3'),
      ],
      [rule('r', { op: 'eq', left: { field: 'q_a' }, right: { value: true } }, [{ jump: 'q_p3' }], 'q_a')],
      'classic',
    );
    const s = evaluateForm({ definition: d, answers: { q_a: true } });
    expect(s.visible.has('q_same')).toBe(true);
    expect([...s.skipped]).toEqual(['p_2', 'q_p2']);
  });

  it('ends the form after `at` with the rule ending, skipping the rest', () => {
    const d = def(
      [f('core/yes_no', 'q_ok'), f('core/short_text', 'q_more', { required: true })],
      [rule('r_end', { op: 'eq', left: { field: 'q_ok' }, right: { value: false } }, [{ ending: 'e_alt' }], 'q_ok')],
    );
    const s = evaluateForm({ definition: d, answers: { q_ok: false } });
    expect(s.endsAfter).toBe('q_ok');
    expect(s.ending).toBe('e_alt');
    expect(s.required.size).toBe(0);
    expect(s.jumps.get('q_ok')).toBe('end');
  });

  it('picks an ending at submit for rules without `at`, first holding rule wins', () => {
    const d = def(
      [f('core/nps', 'q_s'), f('core/short_text', 'q_x')],
      [
        rule('r_a', { op: 'gte', left: { field: 'q_s' }, right: { value: 9 } }, [{ ending: 'e_alt' }]),
        rule('r_b', { op: 'gte', left: { field: 'q_s' }, right: { value: 0 } }, [{ ending: 'e_thanks' }]),
      ],
    );
    expect(evaluateForm({ definition: d, answers: { q_s: 10 } }).ending).toBe('e_alt');
    expect(evaluateForm({ definition: d, answers: { q_s: 3 } }).ending).toBe('e_thanks');
    expect(evaluateForm({ definition: d, answers: { q_s: 3 } }).visible.has('q_x')).toBe(true);
  });

  it('ignores a jump whose `at` question is skipped by an earlier jump', () => {
    const d = def(
      [f('core/yes_no', 'q_a'), f('core/yes_no', 'q_b'), f('core/short_text', 'q_c'), f('core/short_text', 'q_d')],
      [
        rule('r_1', { op: 'eq', left: { field: 'q_a' }, right: { value: true } }, [{ jump: 'q_c' }], 'q_a'),
        rule('r_2', { op: 'eq', left: { field: 'q_b' }, right: { value: true } }, [{ jump: 'q_d' }], 'q_b'),
      ],
    );
    const s = evaluateForm({ definition: d, answers: { q_a: true, q_b: true } });
    expect([...s.visible]).toEqual(['q_a', 'q_c', 'q_d']);
    expect(s.jumps.has('q_b')).toBe(false);
  });

  it('skips unfinished rules ("Not finished" in the builder)', () => {
    const d = def(
      [f('core/yes_no', 'q_a'), f('core/short_text', 'q_b', { hiddenByDefault: true })],
      [{ id: 'r', when: { not: { op: 'eq', left: { field: 'q_a' } } }, then: [{ show: 'q_b' }] }],
    );
    expect(evaluateForm({ definition: d, answers: {} }).visible.has('q_b')).toBe(false);
  });

  it('ignores backward jumps and unknown targets instead of looping', () => {
    const d = def(
      [f('core/short_text', 'q_a'), f('core/yes_no', 'q_b'), f('core/short_text', 'q_c')],
      [
        rule('r_back', { op: 'filled', left: { field: 'q_b' } }, [{ jump: 'q_a' }], 'q_b'),
        rule('r_none', { op: 'filled', left: { field: 'q_b' } }, [{ jump: 'q_zz' }], 'q_b'),
      ],
    );
    const s = evaluateForm({ definition: d, answers: { q_b: true } });
    expect(s.visible.size).toBe(3);
    expect(s.jumps.size).toBe(0);
  });

  it('uses the last field read when a legacy jump has no `at`', () => {
    const d = def(
      [f('core/yes_no', 'q_a'), f('core/short_text', 'q_b'), f('core/short_text', 'q_c')],
      [rule('r', { op: 'eq', left: { field: 'q_a' }, right: { value: true } }, [{ jump: 'q_c' }])],
    );
    expect(evaluateForm({ definition: d, answers: { q_a: true } }).skipped.has('q_b')).toBe(true);
  });

  it('reads `var` operands through the resolver, and as empty without one', () => {
    const d = def(
      [f('core/number', 'q_n'), f('core/short_text', 'q_t', { hiddenByDefault: true })],
      [rule('r', { op: 'gt', left: { var: 'score' }, right: { value: 10 } }, [{ show: 'q_t' }])],
    );
    expect(evaluateForm({ definition: d, answers: { q_n: 20 } }).visible.has('q_t')).toBe(false);
    const s = evaluateForm({ definition: d, answers: { q_n: 20 }, resolveVar: (_n, a) => Number(a.q_n) * 2 });
    expect(s.visible.has('q_t')).toBe(true);
  });

  it('survives a dependency cycle without throwing', () => {
    const d = def(
      [f('core/yes_no', 'q_a', { hiddenByDefault: true }), f('core/yes_no', 'q_b', { hiddenByDefault: true })],
      [
        rule('r_1', { op: 'eq', left: { field: 'q_b' }, right: { value: true } }, [{ show: 'q_a' }]),
        rule('r_2', { op: 'eq', left: { field: 'q_a' }, right: { value: true } }, [{ show: 'q_b' }]),
      ],
    );
    expect(() => evaluateForm({ definition: d, answers: { q_a: true, q_b: true } })).not.toThrow();
  });

  it('never marks hidden fields, statements or page breaks as required', () => {
    const d = def([
      f('core/hidden', 'h_src', { required: true }),
      f('core/statement', 's_intro', { required: true, settings: { body: 'Hi' } }),
      f('core/short_text', 'q_a', { required: true }),
    ]);
    expect([...evaluateForm({ definition: d, answers: {} }).required]).toEqual(['q_a']);
  });

  it('drops a rule ending that names a missing ending', () => {
    const d = def(
      [f('core/yes_no', 'q_a')],
      [rule('r', { op: 'filled', left: { field: 'q_a' } }, [{ ending: 'e_gone' }])],
    );
    expect(evaluateForm({ definition: d, answers: { q_a: true } }).ending).toBeNull();
  });
});
