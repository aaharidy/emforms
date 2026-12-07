/**
 * Touch Target Tests (source scan, Node)
 *
 * One token, `--emf-admin-target`: 36 px for fine pointers, 44 px for coarse ones (WCAG 2.5.5). Kumo `sm` (26 px)
 * buttons are not used in the admin.
 */

/**
 * External Dependencies
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

/** The admin source folder. */
const ADMIN = fileURLToPath(new URL('..', import.meta.url));

/** Every `.tsx` file under a folder (tests left out). */
function tsxFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const path = join(dir, e.name);
    if (e.isDirectory()) return tsxFiles(path);
    return e.name.endsWith('.tsx') && !e.name.endsWith('.test.tsx') ? [path] : [];
  });
}

describe('admin touch targets', () => {
  it('uses no Kumo xs or sm buttons', () => {
    const small = tsxFiles(ADMIN).filter((f) => /size="(xs|sm)"/.test(readFileSync(f, 'utf8')));
    expect(small).toEqual([]);
  });

  it('defines the target token as 36 px, and 44 px for coarse pointers', () => {
    const css = readFileSync(join(ADMIN, 'styles/tokens.css'), 'utf8');
    expect(css).toMatch(/--emf-admin-target:\s*36px/);
    expect(css).toMatch(/@media \(pointer: coarse\)\s*\{[^}]*--emf-admin-target:\s*44px/);
  });

  it('sizes buttons, segmented items, inputs and link buttons with the token', () => {
    const css = readFileSync(join(ADMIN, 'styles/controls.css'), 'utf8');
    expect(css).toMatch(/:is\(button, \[role="button"\]\)[^{]*\{\s*min-block-size: var\(--emf-admin-target\);/);
    for (const sel of ['.emf-admin-seg__item {', '.emf-admin-btn-link {', '.emf-admin-select {']) {
      const block = css.slice(css.indexOf(sel), css.indexOf('}', css.indexOf(sel)));
      expect(block, sel).toContain('min-block-size: var(--emf-admin-target)');
    }
  });
});
