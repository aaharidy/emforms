/**
 * Search Params Tests
 *
 * The router JSON-quotes number-like strings (`range="7"`); our pages must write plain values and read old links.
 */

/**
 * External Dependencies
 */
import { describe, expect, it } from 'vitest';

/**
 * Internal Dependencies
 */
import { plainParam, readSearch, toRouterSearch } from './search';

describe('toRouterSearch', () => {
  it('passes number-like values as numbers so the URL says range=7, not range="7"', () => {
    expect(toRouterSearch({ form: 'frm_1', range: '7', starred: '1', entry: null })).toEqual({
      form: 'frm_1',
      range: 7,
      starred: 1,
    });
  });

  it('keeps strings that only look a bit like numbers', () => {
    expect(toRouterSearch({ a: '007', b: '1e3', c: 'all', d: '' })).toEqual({ a: '007', b: '1e3', c: 'all' });
  });

  it('passes true and false as booleans', () => {
    expect(toRouterSearch({ x: 'true', y: 'false' })).toEqual({ x: true, y: false });
  });
});

describe('readSearch', () => {
  it('reads plain values', () => {
    const p = readSearch('?form=frm_1&range=7&folder=spam');
    expect(p.get('range')).toBe('7');
    expect(p.get('folder')).toBe('spam');
  });

  it('reads old JSON-quoted links (range=%227%22) as plain values', () => {
    const p = readSearch('?form=%22frm_1%22&range=%227%22');
    expect(p.get('range')).toBe('7');
    expect(p.get('form')).toBe('frm_1');
  });

  it('leaves a lone quote or a bad JSON string alone', () => {
    expect(plainParam('"')).toBe('"');
    expect(plainParam('"a\\"')).toBe('"a\\"');
    expect(plainParam('say "hi"')).toBe('say "hi"');
  });
});
