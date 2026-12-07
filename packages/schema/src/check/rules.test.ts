/**
 * Semantic Check Tests: rules, recall, i18n, structure (Node + workerd)
 */

/**
 * External Dependencies
 */
import { describe, expect, it } from 'vitest';

/**
 * Internal Dependencies
 */
import { choice, def, f } from '@/fixtures/forms.fixture';
import type { FormDefinition } from '@/types/form';
import type { LogicRule } from '@/types/logic';
import { checkDefinition } from './index';

/** Codes of every issue at a level. */
function codes(d: FormDefinition, level?: 'error' | 'draft' | 'warning'): string[] {
  return checkDefinition(d)
    .filter((i) => level === undefined || i.level === level)
    .map((i) => i.code);
}

/** Three plain questions plus a yes/no gate. */
const fields = () => [
  f('core/yes_no', 'q_gate'),
  f('core/short_text', 'q_b'),
  f('core/short_text', 'q_c'),
  f('core/nps', 'q_n'),
];

/** One rule. */
const r = (rule: Partial<LogicRule>): LogicRule => ({
  id: 'r_1',
  when: { op: 'eq', left: { field: 'q_gate' }, right: { value: true } },
  then: [],
  ...rule,
});

describe('checkDefinition: jump and ending rules with `at`', () => {
  it('accepts a forward jump after `at`', () => {
    expect(codes(def(fields(), [r({ at: 'q_gate', then: [{ jump: 'q_c' }] })]))).toEqual([]);
  });

  it('needs `at` for a jump (blocks publish only)', () => {
    const issues = checkDefinition(def(fields(), [r({ then: [{ jump: 'q_c' }] })]));
    expect(issues.map((i) => [i.code, i.level])).toEqual([['AT_REQUIRED', 'draft']]);
    expect(issues[0]?.path).toEqual(['logic', 0, 'then', 0, 'at']);
  });

  it('refuses backward jumps, unknown `at`, page-break `at` and reading later fields', () => {
    expect(codes(def(fields(), [r({ at: 'q_c', then: [{ jump: 'q_b' }] })]))).toContain('JUMP_BACKWARD');
    expect(codes(def(fields(), [r({ at: 'q_zz', then: [{ jump: 'q_c' }] })]))).toContain('UNKNOWN_FIELD');
    const withBreak = [...fields(), f('core/page_break', 'p_2'), f('core/short_text', 'q_z')];
    expect(codes(def(withBreak, [r({ at: 'p_2', then: [{ jump: 'q_z' }] })]))).toContain('INVALID_AT');
    const reads = r({
      at: 'q_gate',
      when: { op: 'gt', left: { field: 'q_n' }, right: { value: 5 } },
      then: [{ jump: 'q_c' }],
    });
    expect(codes(def(fields(), [reads]))).toContain('JUMP_READS_LATER_FIELD');
  });

  it('warns about a classic jump inside one page', () => {
    expect(codes(def(fields(), [r({ at: 'q_gate', then: [{ jump: 'q_c' }] })], 'classic'), 'warning')).toEqual([
      'JUMP_SAME_PAGE',
    ]);
  });

  it('checks endings with and without `at`, and one jump per rule', () => {
    expect(codes(def(fields(), [r({ at: 'q_gate', then: [{ ending: 'e_alt' }] })]))).toEqual([]);
    expect(codes(def(fields(), [r({ then: [{ ending: 'e_alt' }] })]))).toEqual([]);
    expect(codes(def(fields(), [r({ then: [{ ending: 'e_none' }] })]))).toEqual(['UNKNOWN_ENDING']);
    expect(codes(def(fields(), [r({ at: 'q_gate', then: [{ jump: 'q_c' }, { ending: 'e_alt' }] })]))).toContain(
      'MULTIPLE_JUMPS',
    );
  });

  it('warns when `at` is set on a show/hide rule', () => {
    expect(codes(def(fields(), [r({ at: 'q_gate', then: [{ hide: 'q_b' }] })]), 'warning')).toEqual(['AT_UNUSED']);
  });
});

describe('checkDefinition: conditions and targets', () => {
  it('checks operators per type and literal values per type', () => {
    expect(
      codes(
        def(fields(), [
          r({ when: { op: 'gt', left: { field: 'q_b' }, right: { value: 'x' } }, then: [{ hide: 'q_c' }] }),
        ]),
      ),
    ).toEqual(['INVALID_OPERATOR']);
    expect(
      codes(
        def(fields(), [
          r({ when: { op: 'gt', left: { field: 'q_n' }, right: { value: 'ten' } }, then: [{ hide: 'q_c' }] }),
        ]),
      ),
    ).toEqual(['INVALID_VALUE']);
    expect(
      codes(
        def(fields(), [
          r({ when: { op: 'eq', left: { field: 'q_gate' }, right: { value: 'yes' } }, then: [{ hide: 'q_c' }] }),
        ]),
      ),
    ).toEqual(['INVALID_VALUE']);
    const withChoice = [choice('q_ch'), f('core/short_text', 'q_x')];
    expect(
      codes(
        def(withChoice, [
          r({ when: { op: 'eq', left: { field: 'q_ch' }, right: { value: 'o_zz' } }, then: [{ hide: 'q_x' }] }),
        ]),
      ),
    ).toEqual(['OPTION_NOT_FOUND']);
  });

  it('refuses conditions on questions without answers and hiding page breaks', () => {
    const withLayout = [
      f('core/statement', 's_x', { settings: { body: 'Hi' } }),
      f('core/page_break', 'p_x'),
      ...fields(),
    ];
    expect(
      codes(def(withLayout, [r({ when: { op: 'filled', left: { field: 's_x' } }, then: [{ hide: 'q_b' }] })])),
    ).toEqual(['FIELD_HAS_NO_ANSWER']);
    expect(codes(def(withLayout, [r({ then: [{ hide: 'p_x' }] })]))).toEqual(['INVALID_TARGET']);
    expect(codes(def(fields(), [r({ then: [{ show: 'q_b' }, { hide: 'q_b' }] })]))).toContain('CONFLICTING_ACTIONS');
  });

  it('warns when Show targets a field that is already visible', () => {
    expect(codes(def(fields(), [r({ then: [{ show: 'q_b' }] })]), 'warning')).toEqual(['SHOW_NOT_HIDDEN']);
  });

  it('finds show/hide cycles, including a rule that reads its own target', () => {
    const loop = [
      f('core/yes_no', 'q_a', { hiddenByDefault: true }),
      f('core/yes_no', 'q_b', { hiddenByDefault: true }),
    ];
    const rules: LogicRule[] = [
      { id: 'r_1', when: { op: 'eq', left: { field: 'q_b' }, right: { value: true } }, then: [{ show: 'q_a' }] },
      { id: 'r_2', when: { op: 'eq', left: { field: 'q_a' }, right: { value: true } }, then: [{ show: 'q_b' }] },
    ];
    const issue = checkDefinition(def(loop, rules)).find((i) => i.code === 'LOGIC_CYCLE');
    expect(issue?.message).toContain('q_a, q_b');
    const self: LogicRule = { id: 'r_s', when: { op: 'filled', left: { field: 'q_a' } }, then: [{ hide: 'q_a' }] };
    expect(codes(def(loop, [self]))).toContain('LOGIC_CYCLE');
  });

  it('refuses over-deep conditions', () => {
    let when: LogicRule['when'] = { op: 'filled', left: { field: 'q_gate' } };
    for (let i = 0; i < 8; i++) when = { not: when };
    expect(codes(def(fields(), [r({ when, then: [{ hide: 'q_b' }] })]), 'error')).toContain('CONDITION_TOO_DEEP');
  });
});

describe('checkDefinition: recall, i18n, structure', () => {
  it('allows recall of earlier answers only, anywhere in endings', () => {
    const ok = [
      f('core/short_text', 'q_name'),
      f('core/short_text', 'q_b', { label: 'Hi {{answer:q_name}}' } as never),
    ];
    expect(codes(def(ok))).toEqual([]);
    const forward = [f('core/short_text', 'q_a', { label: 'Hi {{answer:q_b}}' } as never), f('core/short_text', 'q_b')];
    expect(codes(def(forward))).toEqual(['RECALL_FORWARD']);
    const d = def([f('core/short_text', 'q_a')]);
    d.endings[0] = { id: 'e_thanks', title: 'Bye {{answer:q_zz}}', body: '' };
    expect(codes(d)).toEqual(['UNKNOWN_RECALL']);
  });

  it('checks language tags and flags overlay keys that match nothing', () => {
    const d = def([f('core/short_text', 'q_a')]);
    d.i18n = { default: 'en', translations: { ar: { 'q_a.label': 'سؤال', 'q_gone.label': 'x' }, 'not a tag': {} } };
    const issues = checkDefinition(d);
    expect(issues.filter((i) => i.level === 'error').map((i) => i.code)).toEqual(['INVALID_LANGUAGE']);
    expect(issues.filter((i) => i.level === 'warning').map((i) => i.code)).toEqual(['UNKNOWN_I18N_KEY']);
  });

  it('flags duplicate ids, empty pages and a form with no questions', () => {
    expect(codes(def([f('core/short_text', 'q_a'), f('core/email', 'q_a')]))).toContain('DUPLICATE_ID');
    expect(codes(def([f('core/page_break', 'p_1'), f('core/short_text', 'q_a')]), 'warning')).toEqual(['EMPTY_PAGE']);
    expect(codes(def([]), 'draft')).toEqual(['NO_QUESTIONS']);
  });
});
