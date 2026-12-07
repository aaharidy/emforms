/**
 * Navigation Tests (Node + workerd)
 */

/**
 * External Dependencies
 */
import { describe, expect, it } from 'vitest';

/**
 * Internal Dependencies
 */
import { def, f } from '@/fixtures/forms.fixture';
import { evaluateForm } from './evaluate';
import { missingRequired, nextField, nextPage, pagesOf, previousField, previousPage } from './navigation';

/** Classic form with 3 pages and a jump from page 1 to page 3. */
const classic = def(
  [
    f('core/yes_no', 'q_a'),
    f('core/page_break', 'p_2'),
    f('core/short_text', 'q_b', { required: true }),
    f('core/page_break', 'p_3'),
    f('core/statement', 's_end', { settings: { body: 'Bye' } }),
  ],
  [
    {
      id: 'r',
      at: 'q_a',
      when: { op: 'eq', left: { field: 'q_a' }, right: { value: true } },
      then: [{ jump: 's_end' }],
    },
  ],
  'classic',
);

describe('pages', () => {
  it('splits at page breaks and drops empty pages', () => {
    expect(pagesOf(classic)).toEqual([
      { breakId: null, fieldIds: ['q_a'] },
      { breakId: 'p_2', fieldIds: ['q_b'] },
      { breakId: 'p_3', fieldIds: ['s_end'] },
    ]);
    expect(pagesOf(def([f('core/page_break', 'p_0'), f('core/short_text', 'q_a')]))).toEqual([
      { breakId: 'p_0', fieldIds: ['q_a'] },
    ]);
  });

  it('moves to the next page with something visible, following jumps', () => {
    const jumped = evaluateForm({ definition: classic, answers: { q_a: true } });
    expect(nextPage(classic, jumped, 0)).toBe(2);
    expect(previousPage(classic, jumped, 2)).toBe(0);
    const plain = evaluateForm({ definition: classic, answers: { q_a: false } });
    expect(nextPage(classic, plain, 0)).toBe(1);
    expect(nextPage(classic, plain, 2)).toBe('end');
    expect(previousPage(classic, plain, 0)).toBeNull();
  });
});

describe('screens', () => {
  const conv = { ...classic, display: { ...classic.display, mode: 'conversational' as const } };

  it('steps over page breaks and skipped fields', () => {
    const s = evaluateForm({ definition: conv, answers: { q_a: true } });
    expect(nextField(conv, s, null)).toBe('q_a');
    expect(nextField(conv, s, 'q_a')).toBe('s_end');
    expect(nextField(conv, s, 's_end')).toBe('end');
    expect(previousField(conv, s, 's_end')).toBe('q_a');
    expect(previousField(conv, s, 'q_a')).toBeNull();
    expect(nextField(conv, s, 'q_unknown')).toBe('end');
  });

  it('lists missing required answers', () => {
    const s = evaluateForm({ definition: conv, answers: { q_a: false } });
    expect(missingRequired(s, () => false)).toEqual(['q_b']);
  });
});
