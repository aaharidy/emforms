/**
 * Logic Operator Tests (Node + workerd)
 */

/**
 * External Dependencies
 */
import { describe, expect, it } from 'vitest';

/**
 * Internal Dependencies
 */
import { answersReader, evaluateCondition } from './condition';
import { applyOperator, isEmptyValue, toNumber } from './operators';
import { operatorsForType } from './operators-by-type';
import { conditionDepth, conditionFields, isConditionComplete, isRuleComplete } from './refs';

describe('applyOperator', () => {
  it('compares text case-insensitively and trimmed', () => {
    expect(applyOperator('eq', ' Hello ', 'hello')).toBe(true);
    expect(applyOperator('neq', 'a', 'b')).toBe(true);
    expect(applyOperator('contains', 'Hello World', 'WORLD')).toBe(true);
    expect(applyOperator('contains', 'Hello', '')).toBe(false);
  });

  it('compares numbers and numeric text by value', () => {
    expect(applyOperator('eq', 7, '7')).toBe(true);
    expect(applyOperator('gt', '10', 9)).toBe(true);
    expect(applyOperator('lte', 3, 3)).toBe(true);
    expect(applyOperator('lt', 'abc', 3)).toBe(false);
    expect(applyOperator('gte', null, 0)).toBe(false);
  });

  it('compares ISO dates by order', () => {
    expect(applyOperator('gt', '2026-11-15', '2026-01-01')).toBe(true);
    expect(applyOperator('lt', '2026-11-15T09:00', '2026-11-15T10:00')).toBe(true);
    expect(applyOperator('gt', 'tomorrow', '2026-01-01')).toBe(false);
  });

  it('treats lists as sets for eq and as "has any" for in', () => {
    expect(applyOperator('eq', ['o_a', 'o_b'], ['o_b', 'o_a'])).toBe(true);
    expect(applyOperator('eq', ['o_a', 'o_b'], ['o_a'])).toBe(false);
    expect(applyOperator('eq', ['o_a', 'o_b'], 'o_b')).toBe(true);
    expect(applyOperator('in', 'o_a', ['o_a', 'o_c'])).toBe(true);
    expect(applyOperator('in', ['o_x', 'o_c'], ['o_a', 'o_c'])).toBe(true);
    expect(applyOperator('contains', ['o_a', 'o_b'], 'o_b')).toBe(true);
  });

  it('matches booleans to true/false text only', () => {
    expect(applyOperator('eq', true, 'true')).toBe(true);
    expect(applyOperator('eq', false, false)).toBe(true);
    expect(applyOperator('eq', true, 1)).toBe(false);
  });

  it('says filled/empty for every value shape', () => {
    for (const v of [null, undefined, '', '  ', [], Number.NaN]) {
      expect(applyOperator('empty', v, undefined)).toBe(true);
      expect(isEmptyValue(v)).toBe(true);
    }
    for (const v of ['x', 0, false, ['o_a'], [{ key: 'k' }]]) expect(applyOperator('filled', v, undefined)).toBe(true);
  });

  it('is false for empty left sides except neq and empty', () => {
    expect(applyOperator('eq', null, 'x')).toBe(false);
    expect(applyOperator('neq', null, 'x')).toBe(true);
    expect(applyOperator('in', null, ['x'])).toBe(false);
  });

  it('returns false for an unknown operator', () => {
    expect(applyOperator('like' as never, 'a', 'a')).toBe(false);
  });
});

describe('toNumber', () => {
  it('reads only plain decimal numbers', () => {
    expect(toNumber(' 1.5 ')).toBe(1.5);
    expect(toNumber('1e3')).toBe(1000);
    expect(toNumber('0x10')).toBeNull();
    expect(toNumber('12abc')).toBeNull();
    expect(toNumber(Number.POSITIVE_INFINITY)).toBeNull();
  });
});

describe('evaluateCondition', () => {
  const reader = answersReader({ q_a: 'x', q_n: 5 });

  it('handles all / any / not with the empty-group rules', () => {
    expect(evaluateCondition({ all: [] }, reader)).toBe(true);
    expect(evaluateCondition({ any: [] }, reader)).toBe(false);
    expect(evaluateCondition({ not: { op: 'eq', left: { field: 'q_a' }, right: { value: 'y' } } }, reader)).toBe(true);
    expect(
      evaluateCondition(
        {
          any: [
            { op: 'gt', left: { field: 'q_n' }, right: { value: 9 } },
            { op: 'filled', left: { field: 'q_a' } },
          ],
        },
        reader,
      ),
    ).toBe(true);
  });

  it('compares two fields with each other', () => {
    expect(evaluateCondition({ op: 'eq', left: { field: 'q_n' }, right: { field: 'q_n' } }, reader)).toBe(true);
  });

  it('is false beyond the depth limit and for unfinished comparisons', () => {
    let deep: Parameters<typeof evaluateCondition>[0] = { all: [] };
    for (let i = 0; i < 10; i++) deep = { not: deep };
    expect(evaluateCondition(deep, reader)).toBe(false);
    expect(evaluateCondition({ op: 'eq', left: { field: 'q_a' } }, reader)).toBe(false);
  });
});

describe('refs', () => {
  it('lists read fields once, in order', () => {
    expect(
      conditionFields({
        all: [
          { op: 'eq', left: { field: 'q_b' }, right: { field: 'q_a' } },
          { op: 'filled', left: { field: 'q_b' } },
        ],
      }),
    ).toEqual(['q_b', 'q_a']);
    expect(conditionDepth({ all: [{ not: { op: 'filled', left: { field: 'q_a' } } }] })).toBe(3);
  });

  it('marks rules without actions or with unfinished comparisons as not complete', () => {
    expect(isConditionComplete({ op: 'filled', left: { field: 'q_a' } })).toBe(true);
    expect(isConditionComplete({ op: 'gt', left: { field: 'q_a' } })).toBe(false);
    expect(isRuleComplete({ id: 'r', when: { all: [] }, then: [] })).toBe(false);
    expect(isRuleComplete({ id: 'r', when: { all: [] }, then: [{ show: '' }] })).toBe(false);
  });
});

describe('operatorsForType', () => {
  it('offers ordering only for numbers and dates, and nothing for layout', () => {
    expect(operatorsForType('core/nps')).toContain('gt');
    expect(operatorsForType('core/date')).toContain('lte');
    expect(operatorsForType('core/email')).not.toContain('gt');
    expect(operatorsForType('core/file')).toEqual(['filled', 'empty']);
    expect(operatorsForType('core/statement')).toEqual([]);
    expect(operatorsForType('acme/signature')).toContain('contains');
  });
});
