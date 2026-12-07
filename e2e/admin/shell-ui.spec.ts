/**
 * Shared admin UI inside the real EmDash shell: toasts (the host's Kumo copy differs from ours), the leave guard and
 * the inbox keys. Dev servers only (EmDash's dev-bypass sign-in). Uses the seeded "Contact (e2e)" form.
 */

/**
 * External Dependencies
 */
import { expect, type Page, test } from '@playwright/test';

/**
 * Internal Dependencies
 */
import { E2E_FORM_ID } from '../engine/seed';

test.skip(process.env.EMFORMS_E2E_PROD === '1', 'dev-bypass answers 403 on production builds');

/** Signs in and opens one of our pages. */
async function open(page: Page, path: string, testId: string): Promise<void> {
  await page.goto(`/_emdash/api/setup/dev-bypass?redirect=/_emdash/admin/plugins/emforms${path}`);
  await page.getByTestId(testId).waitFor({ timeout: 12_000 });
}

test('a toast with Undo shows in the shell, and Undo works', async ({ page }) => {
  // one fresh entry so the inbox has a row
  await page.goto('/f/contact');
  await page.getByLabel('Your name').fill('Toast Example');
  await page.getByLabel('Email').fill('toast@example.test');
  await page.locator('button[type="submit"]').first().click();
  await expect(page.getByText('Your answers were sent.')).toBeVisible();
  await open(page, `/entries?form=${E2E_FORM_ID}&range=all`, 'emforms-entries-page');
  const rows = page.locator('tr[data-entry-id]');
  await rows.first().waitFor();
  await page.keyboard.press('j');
  const id = await rows.first().getAttribute('data-entry-id');
  await page.keyboard.press('e');
  const undo = page.getByTestId('emforms-toast-action');
  await expect(undo).toBeVisible();
  await expect(page.locator(`tr[data-entry-id="${id}"]`)).toHaveCount(0);
  await undo.click();
  await expect(page.locator(`tr[data-entry-id="${id}"]`)).toHaveCount(1);
});

test('Settings holds a sidebar link while a change is unsaved', async ({ page }) => {
  await open(page, '/settings?section=spam', 'emforms-settings-page');
  await page.getByLabel('Keep spam for (days)').fill('12');
  await page.locator('a[href="/_emdash/admin/plugins/emforms/entries"]').first().click();
  const dialog = page.getByRole('alertdialog', { name: 'Leave without saving?' });
  await expect(dialog).toBeVisible();
  await dialog.getByTestId('emforms-leave-stay').click();
  await expect(page).toHaveURL(/\/settings/);
  await page.locator('a[href="/_emdash/admin/plugins/emforms/entries"]').first().click();
  await page.getByTestId('emforms-leave-discard').click();
  await page.getByTestId('emforms-entries-page').waitFor();
});
