/**
 * No Pro imports: import forms and manifest fields.
 */

/**
 * External Dependencies
 */
import { describe, expect, it } from 'vitest';

/**
 * Internal Dependencies
 */
import { importLines, manifestHits } from '../no-pro-imports.mjs';

const SCOPE = `@emforms${'-pro'}`;

describe('importLines', () => {
  it('finds static, dynamic, re-export and require forms', () => {
    const text = [
      `import { a } from '${SCOPE}/pro';`,
      `const m = await import("${SCOPE}/pro/admin");`,
      `export * from '${SCOPE}/licence-format';`,
      `const r = require('${SCOPE}/pro');`,
      `import '${SCOPE}/pro';`,
      `const note = 'see ${SCOPE} docs';`,
    ].join('\n');
    expect(importLines(text)).toEqual([1, 2, 3, 4, 5]);
  });
});

describe('manifestHits', () => {
  it('names dependency fields with the Pro scope', () => {
    const pkg = { dependencies: { zod: '1' }, peerDependencies: { [`${SCOPE}/pro`]: '^1' } };
    expect(manifestHits(pkg)).toEqual([`peerDependencies.${SCOPE}/pro`]);
  });
});
