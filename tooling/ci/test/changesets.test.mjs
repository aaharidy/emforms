/**
 * Changeset files: parsing and validation.
 */

/**
 * External Dependencies
 */
import { describe, expect, it } from 'vitest';

/**
 * Internal Dependencies
 */
import { changesetProblems, parseChangeset } from '../changesets.mjs';

describe('parseChangeset', () => {
  it('accepts an empty changeset (no release)', () => {
    expect(changesetProblems({ 'e.md': '---\n---\n\nDev-only change.\n' }, ['emforms'])).toEqual([]);
  });

  it('reads bumps and summary', () => {
    const text = ['---', '"emforms": minor', "'@emforms/sdk': patch", '---', '', 'Adds x.', ''].join('\n');
    expect(parseChangeset(text)).toEqual({ bumps: { emforms: 'minor', '@emforms/sdk': 'patch' }, summary: 'Adds x.' });
  });
});

describe('changesetProblems', () => {
  it('flags unknown packages, bad bumps, empty summaries and broken headers', () => {
    const problems = changesetProblems(
      {
        'a.md': '---\n"emforms": minor\n---\nok\n',
        'b.md': '---\n"@emforms/playground-node": patch\n---\nx\n',
        'c.md': '---\n"emforms": huge\n---\n',
        'd.md': 'no header',
      },
      ['emforms', '@emforms/sdk'],
    );
    expect(problems).toEqual([
      'b.md: @emforms/playground-node is not a published package here',
      'c.md: no summary',
      'c.md: emforms has bump "huge"',
      'd.md: missing --- front matter',
    ]);
  });
});
