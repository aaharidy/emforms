/**
 * Admin Accessibility (dev servers: EmDash's dev-bypass sign-in)
 *
 * axe (WCAG 2.2 AA, every impact) on each emforms admin page and its main dialogs, light and dark. Only our own
 * roots are checked; EmDash chrome is not ours.
 */

/**
 * External Dependencies
 */
import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';

/**
 * Internal Dependencies
 */
import { E2E_FORM_ID } from '../engine/seed';
import { dismissWelcome, shortTextContrast } from './short-text-contrast';

test.skip(process.env.EMFORMS_E2E_PROD === '1', 'dev-bypass answers 403 on production builds');
// one page at a time: parallel admin loads on a dev server (Cloudflare above all) compile slowly and time out
test.describe.configure({ mode: 'serial' });

/** Admin base of our plugin. */
const ADMIN = '/_emdash/admin/plugins/emforms';

/** Our roots: pages, widgets, portaled dialogs and drawers. */
const ROOTS = [
  '.emf-admin-page',
  '.emf-int-page',
  '.emf-admin-widget',
  '.emf-admin-dialog',
  '.emf-int-dialog',
  '.emf-admin-drawer-layer',
];

/** Pages and the test id that says each one has loaded. */
const PAGES: Array<[string, string, string]> = [
  ['forms', '', 'emforms-forms-page'],
  ['builder', `/edit?form=${E2E_FORM_ID}`, 'emforms-outline'],
  ['entries', `/entries?form=${E2E_FORM_ID}`, 'emforms-entries-page'],
  ['analytics', `/analytics?form=${E2E_FORM_ID}`, 'emforms-analytics-page'],
  ['settings', '/settings', 'emforms-settings-page'],
  ['import', '/import', 'emforms-import-page'],
];

/** Signs in once per context and opens a page; EmDash's welcome dialog is closed whenever it shows up. */
async function open(page: Page, path: string): Promise<void> {
  await dismissWelcome(page);
  await page.goto(`/_emdash/api/setup/dev-bypass?redirect=${encodeURIComponent(`${ADMIN}${path}`)}`);
}

/** Runs axe on every root that is on the page and returns readable violations. */
async function violations(page: Page): Promise<string[]> {
  // Base UI's focus guards get role="button" in Safari only (for VoiceOver); they are library parts, not ours
  let axe = new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
    .exclude('[data-base-ui-focus-guard]');
  let found = 0;
  for (const root of ROOTS) {
    if ((await page.locator(root).count()) === 0) continue;
    axe = axe.include(root);
    found += 1;
  }
  expect(found, 'no emforms root on the page').toBeGreaterThan(0);
  const result = await axe.analyze();
  const fromAxe = result.violations.map(
    (v) => `${v.id}: ${v.nodes.map((n) => `${n.target.join(' ')} ${(n.failureSummary ?? '').split('\n')[1] ?? ''}`)}`,
  );
  // axe skips one-digit counts and other very short text
  return [...fromAxe, ...(await shortTextContrast(page, ROOTS))];
}

for (const colorScheme of ['light', 'dark'] as const) {
  test.describe(`${colorScheme} scheme`, () => {
    test.use({ colorScheme });

    for (const [name, path, testId] of PAGES) {
      test(`axe: ${name}`, async ({ page }) => {
        await open(page, path);
        await expect(page.getByTestId(testId)).toBeVisible({ timeout: 12_000 });
        expect(await violations(page)).toEqual([]);
      });
    }

    test('axe: integrations, both tabs', async ({ page }) => {
      await open(page, '/integrations');
      const catalog = page.getByRole('tab', { name: /Catalog/ });
      await expect(catalog).toBeVisible({ timeout: 12_000 });
      expect(await violations(page)).toEqual([]);
      await catalog.click();
      await expect(catalog).toHaveAttribute('aria-selected', 'true');
      expect(await violations(page)).toEqual([]);
    });

    test('axe: integrations with a connection in the table', async ({ page }) => {
      const name = `QA table ${colorScheme} ${Date.now().toString(36)}`;
      await open(page, '/integrations');
      const add = page.getByTestId('emforms-add-connection');
      await expect(add).toBeVisible({ timeout: 12_000 });
      test.skip(await page.getByText('Saved secrets are not available').isVisible(), 'no EMDASH_ENCRYPTION_KEY');
      await add.click();
      await page.getByRole('button', { name: 'Connect Webhooks', exact: true }).click();
      await page.getByRole('dialog').getByLabel('Name').fill(name);
      await page.getByRole('dialog').getByLabel('Webhook URL').fill('https://hooks.example.test/table');
      await page.getByTestId('emforms-connect-save').click();
      await page.getByTestId('emforms-secret-done').click();
      const actions = page.getByRole('button', { name: `Actions for ${name}` });
      await expect(actions).toBeVisible();
      expect(await violations(page)).toEqual([]);
      await actions.click();
      await page.getByRole('menuitem', { name: 'Delete…' }).click();
      await page.getByRole('alertdialog').getByRole('button', { name: 'Delete connection' }).click();
      await expect(actions).toBeHidden();
    });

    test('axe: Add question palette; Escape returns focus', async ({ page }) => {
      await open(page, `/edit?form=${E2E_FORM_ID}`);
      await page.getByTestId('emforms-add-question').click({ timeout: 12_000 });
      await expect(page.getByTestId('emforms-palette')).toBeVisible();
      expect(await violations(page)).toEqual([]);
      await page.getByTestId('emforms-palette-core/number').focus();
      await page.keyboard.press('Escape');
      await expect(page.getByTestId('emforms-palette')).toBeHidden();
      await expect(page.getByTestId('emforms-add-question')).toBeFocused();
    });

    test('axe: New form dialog; Escape returns focus', async ({ page }) => {
      await open(page, '');
      const trigger = page.getByTestId('emforms-new-form');
      // keyboard open: Safari does not focus a button on mouse click, so there is no trigger focus to restore
      await expect(trigger).toBeVisible({ timeout: 12_000 });
      await trigger.focus();
      await page.keyboard.press('Enter');
      await expect(page.getByRole('dialog')).toBeVisible();
      expect(await violations(page)).toEqual([]);
      await page.keyboard.press('Escape');
      await expect(page.getByRole('dialog')).toBeHidden();
      await expect(trigger).toBeFocused();
    });
    test('deleting a form announces it and keeps focus on the page', async ({ page }) => {
      // two cold admin loads (the list, then back to it after creating); one dev load can take ~6 s on a CI runner
      test.slow();
      const title = `Throwaway ${colorScheme} ${Date.now().toString(36)}`;
      await open(page, '');
      await page.getByTestId('emforms-new-form').click({ timeout: 12_000 });
      await page.getByTestId('emforms-template-blank').first().click();
      await page.getByTestId('emforms-new-form-title').fill(title);
      await page.getByTestId('emforms-create-form').click();
      await page.waitForURL(/\/edit\?form=frm_/);
      await page.goto(ADMIN);
      const menu = page.getByRole('button', { name: `More actions for ${title}` });
      await expect(menu).toBeVisible({ timeout: 12_000 });
      // a draft row shows the info badge
      expect(await violations(page)).toEqual([]);
      await menu.click();
      await page.getByTestId('emforms-row-delete').click();
      await page.getByRole('alertdialog').getByRole('button', { name: 'Delete form' }).click();
      await expect(page.getByTestId('emforms-forms-status')).toHaveText('Form deleted.');
      await expect(page.getByTestId('emforms-new-form')).toBeFocused();
    });
  });
}
