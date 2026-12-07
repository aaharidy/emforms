/**
 * Size gate: reading dev/size.mjs output and the baseline ratchet.
 */

/**
 * External Dependencies
 */
import { describe, expect, it } from 'vitest';

/**
 * Internal Dependencies
 */
import { baselineProblems, parseSizeOutput } from '../size.mjs';

const OUTPUT = [
  'chunk                          kind   gz',
  'client.js                      core   3.71 KB',
  'ok   core (all core chunks): 7.94 KB gz (budget 12 KB)',
  'FAIL validate: 4.50 KB gz (budget 4 KB)',
  'ok   base.css: 3.26 KB gz (budget 6 KB)',
].join('\n');

describe('parseSizeOutput', () => {
  it('reads budget lines in bytes and keeps FAIL lines', () => {
    expect(parseSizeOutput(OUTPUT)).toEqual({
      sizes: { core: 8131, validate: 4608, 'base.css': 3338 },
      failed: ['FAIL validate: 4.50 KB gz (budget 4 KB)'],
    });
  });
});

describe('baselineProblems', () => {
  const config = { baseline: { core: 8131, uploads: 1444 }, tolerance: { bytes: 64, ratio: 0.01 } };

  it('passes sizes within the tolerance and new chunks', () => {
    expect(baselineProblems({ core: 8190, uploads: 1444, fresh: 500 }, config)).toEqual([]);
  });

  it('fails growth past the baseline', () => {
    expect(baselineProblems({ core: 8300 }, config)[0]).toMatch(/core: grew from 8131 B to 8300 B/);
  });
});
