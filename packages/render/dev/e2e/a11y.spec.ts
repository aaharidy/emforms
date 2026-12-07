/**
 * axe in a Real Browser (WCAG 2.2 AA, colour contrast included), every demo page, with and without the runtime
 * (`?nojs=1` serves the page without the script; axe itself needs JS, so it cannot run in the *-nojs projects)
 */

/**
 * External Dependencies
 */
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

const PAGES = [
  '/classic',
  '/conversational',
  '/conv-sink',
  '/rtl',
  '/dark',
  '/dark-accent',
  '/paper-dark',
  '/contrast-dark',
  '/paper-auto',
  '/paper',
  '/contrast',
  '/draft',
  '/classic?emf=ok',
];

for (const path of PAGES) {
  test(`axe: ${path}`, async ({ page }) => {
    // 'auto' pages follow the OS: check them dark
    if (path.endsWith('-auto')) await page.emulateMedia({ colorScheme: 'dark' });
    await page.goto(path);
    await page.waitForLoadState('networkidle');
    const result = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze();
    expect(result.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);
  });
}

test('touch targets are at least 44 px high', async ({ page }) => {
  await page.goto('/classic');
  const small = await page
    .locator('.emf-option:visible, .emf-input:visible, .emf-btn:visible')
    .evaluateAll((els) => els.filter((e) => e.getBoundingClientRect().height < 44).map((e) => e.className));
  expect(small).toEqual([]);
});
