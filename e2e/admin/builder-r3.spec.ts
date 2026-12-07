/**
 * Builder, design round 3 (node playground, dev server)
 *
 * Measured layout checks for the builder and the New form dialog: chrome height at 1024×768 (V3-12), readable logic
 * selects at 1024 (V3-03), outline label room (V3-25), the dark selected-row icon (V3-27), logic map arcs, the 720 px
 * desktop preview (V3-26), bottom-centre toasts that close on Undo (I3-09, I3-01), and the New form dialog: no
 * sideways scroll at 390 (I3-05), a fixed header with a scrolling grid (V3-19) and one width for both steps with
 * focus on the name (I3-16).
 */

/**
 * External Dependencies
 */
import { expect, type Page, test } from '@playwright/test';

test.skip(process.env.EMFORMS_E2E_PROD === '1', 'dev-bypass answers 403 on production builds');
test.describe.configure({ mode: 'serial' });

/** Admin base of our plugin. */
const ADMIN = '/_emdash/admin/plugins/emforms';

/** JSON headers for our private routes. */
const HEADERS = { 'content-type': 'application/json', 'X-EmDash-Request': '1' };

let page: Page;
let npsId = '';

/** Closes EmDash's first-run welcome dialog when it shows. */
async function dismissWelcome(p: Page): Promise<void> {
  const button = p.getByRole('button', { name: 'Get Started' });
  if (await button.isVisible().catch(() => false)) await button.click();
}

/** Opens the builder of the NPS form on one tab at one size. */
async function openBuilder(tab = '', width = 1440, height = 900): Promise<void> {
  await page.setViewportSize({ width, height });
  await page.goto(`${ADMIN}/edit?form=${npsId}${tab ? `&tab=${tab}` : ''}`);
  await dismissWelcome(page);
  await expect(page.getByTestId('emforms-builder')).toBeVisible({ timeout: 12_000 });
}

test.beforeAll(async ({ browser }) => {
  page = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
  await page.goto(`/_emdash/api/setup/dev-bypass?redirect=${ADMIN}`);
  await page.getByTestId('emforms-forms-page').waitFor({ timeout: 12_000 });
  const res = await page.request.post('/_emdash/api/plugins/emforms/forms/create', {
    headers: HEADERS,
    data: { title: `R3 NPS ${Date.now().toString(36)}`, template: 'core/nps' },
  });
  npsId = ((await res.json()) as { data: { id: string } }).data.id;
});

test.afterAll(async () => {
  await page.request.post('/_emdash/api/plugins/emforms/forms/delete', { headers: HEADERS, data: { id: npsId } });
  await page?.context().close();
});

test('at 1024×768 the panes start right under one header (actions on the title row, switch in the tab row)', async () => {
  await openBuilder('', 1024, 768);
  const grid = await page.locator('.emf-admin-build__grid').boundingBox();
  expect(grid?.y ?? 999).toBeLessThan(270);
  const title = await page.locator('.emf-admin-ph__title').boundingBox();
  const publish = await page.getByTestId('emforms-publish').boundingBox();
  expect(
    Math.abs((publish?.y ?? 0) + (publish?.height ?? 0) / 2 - ((title?.y ?? 0) + (title?.height ?? 0) / 2)),
  ).toBeLessThan(12);
  await expect(page.locator('.emf-admin-ph__tools [data-testid="emforms-build-view-preview"]')).toBeVisible();
  await expect(page.getByTestId('emforms-undo')).toBeHidden();
  await expect(page.getByTestId('emforms-header-more')).toBeVisible();
});

test('at 1024 the logic rules get the full width and the question select shows its text', async () => {
  await openBuilder('logic', 1024, 768);
  const trigger = page.getByTestId('emforms-cond-question').first().locator('[data-kumo-part="trigger"]');
  const width = await trigger.evaluate((el) => el.getBoundingClientRect().width);
  expect(width).toBeGreaterThan(220);
  const rules = await page.locator('.emf-admin-logic__rules').boundingBox();
  const map = await page.locator('.emf-admin-logicmap').boundingBox();
  // map below the rules, not beside them
  expect(map?.y ?? 0).toBeGreaterThan((rules?.y ?? 0) + (rules?.height ?? 0) - 1);
});

test('the logic map draws an arc for each rule', async () => {
  await openBuilder('logic');
  const arcs = page.getByTestId('emforms-logic-arcs').locator('.emf-admin-maparcs__arc');
  expect(await arcs.count()).toBeGreaterThanOrEqual(2);
  await expect(page.locator('.emf-admin-logicmap')).not.toContainText('{{answer');
});

test('outline labels get at least 140 px at 1440 and the dark selected row icon uses the row colour', async () => {
  await openBuilder();
  const label = await page
    .locator('.emf-admin-orow__label')
    .nth(1)
    .evaluate((el) => el.getBoundingClientRect().width);
  expect(label).toBeGreaterThan(140);
  await page.evaluate(() => {
    document.documentElement.dataset.mode = 'dark';
    document.documentElement.classList.add('dark');
  });
  const colours = await page
    .locator('.emf-admin-orow[data-selected]')
    .evaluate((row) => [
      getComputedStyle(row).color,
      getComputedStyle(row.querySelector('.emf-admin-orow__logic') ?? row).color,
    ]);
  expect(colours[1]).toBe(colours[0]);
});

test('the Build preview renders the 720 px desktop frame (same layout as Design)', async () => {
  await openBuilder();
  await expect(page.locator('.emf-admin-preview')).toContainText('Desktop · 720 px');
});

test('a delete toast sits bottom-centre, clear of the settings pane, and Undo closes it', async () => {
  await openBuilder();
  const rows = page.getByTestId('emforms-outline-select');
  await rows.nth(1).click();
  await rows.nth(1).press('Delete');
  const confirm = page.getByRole('button', { name: 'Delete question' });
  if (await confirm.isVisible().catch(() => false)) await confirm.click();
  const toast = page.locator('[role="region"][aria-live] [role="dialog"]').first();
  await expect(toast).toBeVisible();
  const t = await toast.boundingBox();
  const settings = await page.locator('.emf-admin-settings').boundingBox();
  expect((t?.x ?? 0) + (t?.width ?? 0)).toBeLessThanOrEqual((settings?.x ?? 0) + 1);
  await page.getByTestId('emforms-toast-action').click();
  await expect(page.getByTestId('emforms-toast-action')).toHaveCount(0);
  await expect(page.getByTestId('emforms-outline-row')).toHaveCount(5);
});

test('New form at 390: nothing wider than the dialog, header fixed while the grid scrolls', async () => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(ADMIN);
  await dismissWelcome(page);
  await page.getByTestId('emforms-new-form').click();
  const dialog = page.locator('.emf-admin-dialog');
  await expect(dialog).toBeVisible();
  const box = await dialog.evaluate((d) => ({
    sw: d.scrollWidth,
    cw: d.clientWidth,
    sh: d.scrollHeight,
    ch: d.clientHeight,
  }));
  expect(box.sw).toBeLessThanOrEqual(box.cw);
  expect(box.sh).toBeLessThanOrEqual(box.ch + 1);
  const grid = await page.locator('.emf-admin-picker__scroll').evaluate((g) => g.scrollHeight > g.clientHeight);
  expect(grid).toBe(true);
  await expect(page.getByRole('button', { name: 'Cancel' })).toBeInViewport();
  await page.keyboard.press('Escape');
});

test('New form keeps one width for both steps and puts focus on the name', async () => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(ADMIN);
  await page.getByTestId('emforms-new-form').click();
  const dialog = page.locator('.emf-admin-dialog');
  const w1 = (await dialog.boundingBox())?.width ?? 0;
  await expect(page.locator('.emf-admin-picker input[type="search"]')).toBeFocused();
  await page.locator('[role="dialog"] [data-testid="emforms-template-core/nps"]').click();
  await expect(page.getByTestId('emforms-new-form-title')).toBeFocused();
  expect((await dialog.boundingBox())?.width ?? 0).toBe(w1);
  await page.keyboard.press('Escape');
});

test('Change type: icon and text 8 px apart, the change is announced and focus stays on the button', async () => {
  await openBuilder();
  await page.getByTestId('emforms-outline-select').first().click();
  await page.getByTestId('emforms-change-type').click();
  const gap = await page
    .getByRole('menuitem')
    .first()
    .locator('.emf-admin-menuitem')
    .evaluate((el) => getComputedStyle(el).columnGap);
  expect(gap).toBe('8px');
  await page.getByRole('menuitem').first().click();
  await expect(page.getByTestId('emforms-change-type')).toBeFocused();
  await expect(page.getByTestId('emforms-announcer')).toContainText('01 is now');
});
