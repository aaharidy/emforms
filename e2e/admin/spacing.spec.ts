/**
 * Admin spacing guard: our pages and dialogs keep EmDash's spacing.
 * Dev servers only (EmDash's dev-bypass sign-in).
 */

/**
 * External Dependencies
 */
import { expect, type Page, test } from '@playwright/test';

test.skip(process.env.EMFORMS_E2E_PROD === '1', 'dev-bypass answers 403 on production builds');

/** Signs in and opens one of our pages. */
async function open(page: Page, path: string, testId: string): Promise<void> {
  await page.goto(`/_emdash/api/setup/dev-bypass?redirect=/_emdash/admin/plugins/emforms${path}`);
  await page.getByTestId(testId).waitFor({ timeout: 12_000 });
}

/** Box of the first match. */
async function box(page: Page, selector: string): Promise<{ x: number; y: number; w: number; h: number }> {
  return page
    .locator(selector)
    .first()
    .evaluate((el) => {
      const r = el.getBoundingClientRect();
      return { x: r.x, y: r.y, w: r.width, h: r.height };
    });
}

/** Computed style value of the first match. */
async function css(page: Page, selector: string, prop: string): Promise<string> {
  return page
    .locator(selector)
    .first()
    .evaluate((el, p) => getComputedStyle(el).getPropertyValue(p), prop);
}

test('a page adds no padding of its own and puts 24 px between header and content', async ({ page }) => {
  await open(page, '', 'emforms-forms-page');
  const main = await box(page, 'main');
  const root = await box(page, '[data-testid="emforms-forms-page"]');
  expect(root.x - main.x).toBe(24);
  expect(root.y - main.y).toBe(24);
  expect(await css(page, '[data-testid="emforms-forms-page"]', 'row-gap')).toBe('24px');
  const header = await box(page, '.emf-admin-ph');
  const next = await page
    .locator('.emf-admin-ph + *')
    .first()
    .evaluate((el) => el.getBoundingClientRect().y);
  expect(Math.round(next - (header.y + header.h))).toBe(24);
  expect(await css(page, '.emf-admin-ph', 'padding-bottom')).toBe('16px');
});

test('a section puts 12 px between its heading and its content', async ({ page }) => {
  await open(page, '/settings', 'emforms-settings-page');
  await page.locator('.emf-admin-section__head').first().waitFor();
  expect(await css(page, '.emf-admin-section', 'row-gap')).toBe('12px');
});

test('every dialog has 24 px padding, a Close button and 8 px between footer buttons', async ({ page }) => {
  await open(page, '', 'emforms-forms-page');
  await page.getByTestId('emforms-new-form').click();
  // Kumo's popup drops data-testid; the header row carries it, the frame is .emf-admin-dialog
  await page.getByTestId('emforms-new-form-dialog').waitFor();
  const dialog = page.locator('.emf-admin-dialog');
  // measure after the open animation (WebKit runs it longer; mid-zoom the Close button sat 42 px off)
  await page.evaluate(() =>
    Promise.all(
      document
        .getAnimations()
        .filter((a) => a.effect?.getComputedTiming().endTime !== Number.POSITIVE_INFINITY)
        .map((a) => a.finished.catch(() => undefined)),
    ),
  );
  expect(await css(page, '.emf-admin-dialog', 'padding')).toBe('24px');
  expect(await css(page, '.emf-admin-dialog', 'row-gap')).toBe('16px');
  const frame = await box(page, '.emf-admin-dialog');
  const close = await box(page, '[data-testid="emforms-dialog-close"]');
  expect(Math.round(frame.x + frame.w - (close.x + close.w))).toBe(16);
  expect(Math.round(close.y - frame.y)).toBe(16);
  await expect(dialog.getByRole('button', { name: 'Close' })).toBeVisible();
  expect(await css(page, '.emf-admin-dialog__actions', 'column-gap')).toBe('8px');
  // Kumo positions the dialog; ours must never override it (it once fell to the page bottom, cut off).
  expect(await css(page, '.emf-admin-dialog', 'position')).toBe('fixed');
  const view = page.viewportSize() ?? { width: 0, height: 0 };
  expect(frame.x).toBeGreaterThanOrEqual(0);
  expect(frame.y).toBeGreaterThanOrEqual(0);
  expect(frame.x + frame.w).toBeLessThanOrEqual(view.width);
  expect(frame.y + frame.h).toBeLessThanOrEqual(view.height);
  expect(Math.abs(frame.x + frame.w / 2 - view.width / 2)).toBeLessThan(2);
  await dialog.getByRole('button', { name: 'Close' }).click();
  await expect(dialog).toBeHidden();
});

test('phones: the forms list and the inbox never scroll sideways', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  for (const [path, id] of [
    ['', 'emforms-forms-page'],
    ['/entries', 'emforms-entries-page'],
  ] as const) {
    await open(page, path, id);
    const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(over).toBeLessThanOrEqual(0);
  }
});
