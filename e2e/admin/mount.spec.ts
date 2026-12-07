/**
 * Admin: the emforms page mounts (dev servers only: uses EmDash's dev-bypass sign-in).
 */

/**
 * External Dependencies
 */
import { expect, test } from '@playwright/test';

test.skip(process.env.EMFORMS_E2E_PROD === '1', 'dev-bypass answers 403 on production builds');

test('emforms admin page mounts and the status route answers', async ({ page }) => {
  await page.goto('/_emdash/api/setup/dev-bypass?redirect=/_emdash/admin/plugins/emforms');
  // First admin load in dev compiles the admin bundle.
  await page.getByTestId('emforms-forms-page').waitFor({ timeout: 12_000 });
  const status = await page.request.get('/_emdash/api/plugins/emforms/system/status', {
    headers: { 'X-EmDash-Request': '1' },
  });
  expect(((await status.json()) as { data: { pluginId: string } }).data.pluginId).toBe('emforms');
});

test('all Forms pages sit in one sidebar folder', async ({ page }) => {
  await page.goto('/_emdash/api/setup/dev-bypass?redirect=/_emdash/admin/plugins/emforms/entries');
  await page.getByTestId('emforms-entries-page').waitFor({ timeout: 12_000 });
  for (const name of ['Entries', 'Analytics', 'Settings']) {
    await expect(page.locator(`a[href="/_emdash/admin/plugins/emforms/${name.toLowerCase()}"]`).first()).toHaveText(
      name,
    );
  }
  await expect(page.getByRole('button', { name: 'Forms' }).first()).toBeVisible();
});
