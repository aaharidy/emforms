/**
 * Admin pages, design round 3 (lane B): widths, colours, focus, touch targets, URL ranges and dialogs, measured
 * with getBoundingClientRect / getComputedStyle in a real browser. Dev servers only (EmDash's dev-bypass sign-in).
 */

/**
 * External Dependencies
 */
import { type Browser, expect, type Page, test } from '@playwright/test';

/**
 * Internal Dependencies
 */
import { E2E_FORM_ID } from '../engine/seed';
import { dismissWelcome } from './short-text-contrast';

test.skip(process.env.EMFORMS_E2E_PROD === '1', 'dev-bypass answers 403 on production builds');

/** Signs in and opens one of our pages. */
async function open(page: Page, path: string, testId: string): Promise<void> {
  await dismissWelcome(page);
  await page.goto(
    `/_emdash/api/setup/dev-bypass?redirect=${encodeURIComponent(`/_emdash/admin/plugins/emforms${path}`)}`,
  );
  await page.getByTestId(testId).waitFor({ timeout: 12_000 });
}

/** A phone page with a coarse pointer (touch). */
async function phone(browser: Browser, baseURL: string | undefined): Promise<Page> {
  const ctx = await browser.newContext({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
    ...(baseURL ? { baseURL } : {}),
  });
  return ctx.newPage();
}

/** Relative luminance of an element's colour (`prop`), read through a canvas so oklch() and rgb() both work. */
async function luminanceOf(page: Page, selector: string, prop: 'color' | 'background-color'): Promise<number> {
  return page
    .locator(selector)
    .first()
    .evaluate((el, p) => {
      const ctx = document.createElement('canvas').getContext('2d');
      if (!ctx) return 0;
      ctx.fillStyle = getComputedStyle(el).getPropertyValue(p);
      ctx.fillRect(0, 0, 1, 1);
      const [r, g, b] = [...ctx.getImageData(0, 0, 1, 1).data].slice(0, 3).map((v) => {
        const c = v / 255;
        return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * (r ?? 0) + 0.7152 * (g ?? 0) + 0.0722 * (b ?? 0);
    }, prop);
}

test('forms list at 1024: the Form column is the widest and rows stay one line (V3-01)', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 });
  await open(page, '', 'emforms-forms-table');
  await page.getByTestId('emforms-form-row').first().waitFor();
  const cols = await page
    .locator('[data-testid="emforms-forms-table"] thead th')
    .evaluateAll((ths) => ths.map((th) => th.getBoundingClientRect().width));
  const table = await page.getByTestId('emforms-forms-table').evaluate((t) => t.getBoundingClientRect().width);
  const form = cols[0] ?? 0;
  expect(form).toBe(Math.max(...cols));
  expect(form / table).toBeGreaterThanOrEqual(0.35);
  // title, status and entries keep one line each (completion notes may wrap under 860 px by design)
  // every text there keeps one line (round 2 wrapped to 121–215 px rows); counted in line heights, not pixels,
  // because system fonts differ per OS (Linux WebKit draws the same row about 100 px tall)
  // only the seeded forms: other specs add rows with long titles in parallel
  expect(await page.locator('[data-testid="emforms-form-row"] a[href*="form=frm_01JE2E"]').count()).toBeGreaterThan(0);
  const wrapped = await page.getByTestId('emforms-form-row').evaluateAll((rows) =>
    rows
      .filter((r) => r.querySelector('a[href*="form=frm_01JE2E"]'))
      .flatMap((r) =>
        [
          ...r.querySelectorAll<HTMLElement>(
            ':is(.emf-admin-ft__title, .emf-admin-ft__status, .emf-admin-ft__entries) *',
          ),
        ]
          .filter((el) => [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent?.trim()))
          .filter((el) => el.getClientRects().length > 0)
          .map((el) => {
            const cs = getComputedStyle(el);
            const line = cs.lineHeight === 'normal' ? parseFloat(cs.fontSize) * 1.25 : parseFloat(cs.lineHeight);
            const lines = el.getClientRects().length > 1 ? el.getClientRects().length : el.clientHeight / line;
            return lines >= 1.6 ? `${el.className || el.tagName}: ${el.textContent}` : '';
          })
          .filter(Boolean),
      ),
  );
  expect(wrapped).toEqual([]);
});

test('forms list on a phone: cards keep completion and Edit, nothing scrolls sideways (V3-36)', async ({
  browser,
  baseURL,
}) => {
  const page = await phone(browser, baseURL);
  await open(page, '', 'emforms-forms-table');
  const row = page.getByTestId('emforms-form-row').first();
  await row.waitFor();
  await expect(row.locator('.emf-admin-ft__completion')).toBeVisible();
  await expect(row.getByRole('link', { name: /^Edit / })).toBeVisible();
  const wrap = page.locator('.emf-admin-table-wrap--forms');
  const over = await wrap.evaluate((w) => w.scrollWidth - w.clientWidth);
  expect(over).toBeLessThanOrEqual(1);
  await page.context().close();
});

test('titles and the selected tab are at least as dark as body text; the track is light (V3-02)', async ({ page }) => {
  await open(page, '', 'emforms-forms-page');
  const title = await luminanceOf(page, '.emf-admin-ph__title', 'color');
  const body = await luminanceOf(page, '[data-testid="emforms-forms-page"]', 'color');
  expect(title).toBeLessThanOrEqual(body + 0.001);
  const selected = await luminanceOf(
    page,
    '.emf-admin-seg__item[aria-pressed="true"], .emf-admin-seg__item[aria-current="page"]',
    'color',
  );
  const other = await luminanceOf(
    page,
    '.emf-admin-seg__item:not([aria-pressed="true"]):not([aria-current="page"])',
    'color',
  );
  expect(selected).toBeLessThan(other);
  expect(await luminanceOf(page, '.emf-admin-seg', 'background-color')).toBeGreaterThan(0.85);
});

test('a primary button shows an offset focus outline (I3-18)', async ({ page }) => {
  await open(page, '', 'emforms-forms-page');
  const add = page.getByTestId('emforms-new-form');
  await page.keyboard.press('Tab');
  await add.focus();
  const style = await add.evaluate((el) => {
    const cs = getComputedStyle(el);
    return { style: cs.outlineStyle, width: cs.outlineWidth, offset: cs.outlineOffset };
  });
  expect(style).toEqual({ style: 'solid', width: '2px', offset: '2px' });
});

// One page load each: an old quoted link opens the page, then a pick writes the plain value (a dev load costs seconds).
test('the entries date range writes range=7 and old quoted links still work (I3-02)', async ({ page }) => {
  await open(page, `/entries?form=${E2E_FORM_ID}&range=%2290%22`, 'emforms-entries-page');
  const range = page.getByTestId('emforms-range');
  await expect(range).toContainText('Last 90 days');
  await range.getByRole('combobox').click();
  await page.getByRole('option', { name: 'Last 7 days' }).click();
  await expect.poll(() => new URL(page.url()).searchParams.get('range')).toBe('7');
  expect(page.url()).not.toContain('%22');
  await expect(range).toContainText('Last 7 days');
});

test('the analytics range applies, from a click and from an old quoted link (I3-02)', async ({ page }) => {
  await open(page, `/analytics?form=${E2E_FORM_ID}&range=%2290%22`, 'emforms-analytics-page');
  const range = page.getByTestId('emforms-report-range');
  await expect(range).toContainText('Last 90 days');
  await range.getByRole('combobox').click();
  await page.getByRole('option', { name: 'Last 7 days' }).click();
  await expect.poll(() => new URL(page.url()).searchParams.get('range')).toBe('7');
  await expect(range).toContainText('Last 7 days');
});

test('touch: row checkboxes get a 44 px hit area and Export keeps its buttons in view (I3-17, I3-15)', async ({
  browser,
  baseURL,
}) => {
  const page = await phone(browser, baseURL);
  await open(page, `/entries?form=${E2E_FORM_ID}`, 'emforms-entries-page');
  const hit = page.locator('[data-testid="emforms-entry-row"] .emf-admin-check__hit').first();
  if (await hit.count()) {
    const box = await hit.boundingBox();
    expect(box?.width).toBeGreaterThanOrEqual(44);
    expect(box?.height).toBeGreaterThanOrEqual(44);
  }
  const exportButton = page.getByTestId('emforms-export');
  if (await exportButton.isEnabled()) {
    await exportButton.click();
    const dialog = page.getByRole('dialog');
    await dialog.waitFor();
    const run = page.getByTestId('emforms-export-start');
    const box = await run.boundingBox();
    expect((box?.y ?? 0) + (box?.height ?? 0)).toBeLessThanOrEqual(844);
  }
  await page.context().close();
});

test('dialogs use the width tokens: the Export dialog is 512 px (V3-24)', async ({ page }) => {
  await open(page, `/entries?form=${E2E_FORM_ID}`, 'emforms-entries-page');
  const exportButton = page.getByTestId('emforms-export');
  test.skip(!(await exportButton.isEnabled()), 'no entries to export');
  await exportButton.click();
  const width = await page.locator('.emf-admin-dialog').evaluate((el) => el.getBoundingClientRect().width);
  expect(Math.round(width)).toBe(512);
});

test('settings help text uses the reading width, not the 160 px input (V3-18)', async ({ page }) => {
  await open(page, '/settings?section=spam', 'emforms-settings-page');
  const help = page.locator('.emf-admin-field', { has: page.locator('input[type="number"]') }).first();
  await help.waitFor();
  const widths = await help.evaluate((el) => ({
    field: el.getBoundingClientRect().width,
    input: el.querySelector('input')?.getBoundingClientRect().width ?? 0,
  }));
  expect(widths.input).toBeLessThanOrEqual(160);
  expect(widths.field).toBeGreaterThanOrEqual(400);
});
