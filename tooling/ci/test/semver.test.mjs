/**
 * Minimal semver ranges.
 */

/**
 * External Dependencies
 */
import { describe, expect, it } from 'vitest';

/**
 * Internal Dependencies
 */
import { hasUpperBound, parseRange, satisfies } from '../semver.mjs';

describe('satisfies', () => {
  it.each([
    ['1.4.0', '>=1.4.0 <2', true],
    ['2.0.0', '>=1.4.0 <2', false],
    ['1.3.9', '>=1.4.0 <2', false],
    ['5.90.21', '^5.90.0', true],
    ['6.0.0', '^5.90.0', false],
    ['0.2.5', '^0.2.3', true],
    ['0.3.0', '^0.2.3', false],
    ['1.2.9', '~1.2.3', true],
    ['1.3.0', '~1.2.3', false],
    ['7.4.10', '>=7.4.0 <8', true],
    ['19.2.4', '^19.0.0', true],
    ['1.5.2', '1.x', true],
    ['2.1.0', '1.x || 2', true],
    ['1.0.0', '1.0.0 - 1.2.0', true],
    ['1.2.1', '1.0.0 - 1.2.0', false],
  ])('%s in %s is %s', (v, range, want) => {
    expect(satisfies(v, range)).toBe(want);
  });

  it('rejects bad ranges', () => {
    expect(() => parseRange('latest')).toThrow();
    expect(() => parseRange('')).toThrow();
  });

  it('knows bounded from open ranges', () => {
    expect(hasUpperBound('^1')).toBe(true);
    expect(hasUpperBound('>=1.4 <2')).toBe(true);
    expect(hasUpperBound('>=1.4')).toBe(false);
    expect(hasUpperBound('*')).toBe(false);
  });
});
