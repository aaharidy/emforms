/**
 * Colour Schemes on Any Host Page
 *
 * Every Free theme × light / dark / auto, on a light and on a dark host page; `auto` is checked with the OS in light
 * and in dark. axe (WCAG 2.2 AA, colour contrast included) must be clean in each case.
 */

/**
 * External Dependencies
 */
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

for (const theme of ['core/base', 'core/paper', 'core/contrast']) {
  for (const scheme of ['light', 'dark', 'auto']) {
    for (const host of ['light', 'dark']) {
      for (const os of scheme === 'auto' ? (['light', 'dark'] as const) : (['light'] as const)) {
        test(`axe: ${theme} ${scheme} on a ${host} page (OS ${os})`, async ({ page }) => {
          await page.emulateMedia({ colorScheme: os, reducedMotion: 'reduce' });
          await page.goto(`/matrix?theme=${theme}&scheme=${scheme}&host=${host}`);
          await page.waitForLoadState('networkidle');
          const result = await new AxeBuilder({ page })
            .include('form.emf')
            .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
            .analyze();
          expect(result.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual(
            [],
          );
        });
      }
    }
  }
}
