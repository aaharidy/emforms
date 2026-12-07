/**
 * Core Themes Tests
 */

/**
 * External Dependencies
 */
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';

/**
 * Internal Dependencies
 */
import { DEFAULT_THEME_ID } from '@emforms/schema';
import { CORE_THEMES } from './themes';

/** Reads a theme sheet through the package exports. */
const sheet = (path: string): string => readFileSync(createRequire(import.meta.url).resolve(path), 'utf8');

describe('CORE_THEMES', () => {
  it('lists base, paper and contrast with the schema default first', () => {
    expect(CORE_THEMES.map((t) => t.id)).toEqual([DEFAULT_THEME_ID, 'core/paper', 'core/contrast']);
  });

  it('points at real render sheets whose values match the colour tokens', () => {
    for (const theme of CORE_THEMES) {
      const css = sheet(theme.css ?? '');
      if (theme.id !== DEFAULT_THEME_ID) expect(css).toContain(`[data-theme="${theme.id}"]`);
      for (const token of ['accent', 'text', 'muted'] as const) expect(css).toContain(theme.tokens[token]);
    }
  });

  it('fails for a sheet path that does not exist', () => {
    expect(() => sheet('@emforms/render/themes/missing.css')).toThrow();
  });
});
