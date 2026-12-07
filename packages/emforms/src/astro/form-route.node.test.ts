/**
 * FormRoute Shell Tests
 */

/**
 * External Dependencies
 */
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';

/** Reads a file next to this test. */
const local = (name: string): string => readFileSync(new URL(`./${name}`, import.meta.url), 'utf8');

/** The base theme sheet, through the package exports. */
const baseCss = (): string =>
  readFileSync(createRequire(import.meta.url).resolve('@emforms/render/themes/base.css'), 'utf8');

describe('FormRoute', () => {
  it('wraps the form in classes the theme does not style (a styled wrapper squeezed the conversational page)', () => {
    const classes = [...local('FormRoute.astro').matchAll(/class="([^"]+)"/g)].flatMap((m) =>
      (m[1] ?? '').split(/\s+/),
    );
    const css = baseCss();
    expect(classes.length).toBeGreaterThan(0);
    for (const name of classes) expect(css).not.toMatch(new RegExp(`\\.${name}\\s*[{,:]`));
  });
});
