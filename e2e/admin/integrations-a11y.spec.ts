/**
 * Integrations Dialogs: keyboard path and focus (dev servers; needs a local EMDASH_ENCRYPTION_KEY, see CONTRIBUTING)
 *
 * Add connection → Connect Webhooks → empty save → save → secret shown once → Done → Test → Delete, all by keyboard,
 * with axe (and the short-text check) on each dialog. Skipped when saved secrets are not available.
 */

/**
 * External Dependencies
 */
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';

/**
 * Internal Dependencies
 */
import { dismissWelcome, shortTextContrast } from './short-text-contrast';

test.skip(process.env.EMFORMS_E2E_PROD === '1', 'dev-bypass answers 403 on production builds');
// one flow at a time: they share the connections list and a dev server under parallel load times out
test.describe.configure({ mode: 'serial' });

/** Our roots on this page and its dialogs. */
const ROOTS = ['.emf-int-page', '.emf-int-dialog'];

/** axe plus the short-text check on our roots. */
async function violations(page: Page): Promise<string[]> {
  // Base UI's focus guards get role="button" in Safari only (for VoiceOver); they are library parts, not ours
  let axe = new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
    .exclude('[data-base-ui-focus-guard]');
  for (const root of ROOTS) if (await page.locator(root).count()) axe = axe.include(root);
  const result = await axe.analyze();
  const fromAxe = result.violations.map(
    (v) => `${v.id}: ${v.nodes.map((n) => `${n.target.join(' ')} ${(n.failureSummary ?? '').split('\n')[1] ?? ''}`)}`,
  );
  return [...fromAxe, ...(await shortTextContrast(page, ROOTS))];
}

for (const colorScheme of ['light', 'dark'] as const) {
  test(`connect, test and delete a webhook by keyboard (${colorScheme})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    const name = `QA hook ${colorScheme} ${Date.now().toString(36)}`;
    await dismissWelcome(page);
    await page.goto(
      `/_emdash/api/setup/dev-bypass?redirect=${encodeURIComponent('/_emdash/admin/plugins/emforms/integrations')}`,
    );
    const add = page.getByTestId('emforms-add-connection');
    await expect(add).toBeVisible({ timeout: 12_000 });
    test.skip(await page.getByText('Saved secrets are not available').isVisible(), 'no EMDASH_ENCRYPTION_KEY');
    expect(await violations(page)).toEqual([]);

    // Add connection opens the catalog and says so by moving focus to its tab
    await add.focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('tab', { name: /Catalog/ })).toBeFocused();

    await page.getByRole('button', { name: 'Connect Webhooks', exact: true }).focus();
    await page.keyboard.press('Enter');
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    expect(await violations(page)).toEqual([]);

    // an empty save lands on the field to fix, marked invalid
    await page.getByTestId('emforms-connect-save').focus();
    await page.keyboard.press('Enter');
    const url = dialog.getByLabel('Webhook URL');
    await expect(url).toBeFocused();
    await expect(url).toHaveAttribute('aria-invalid', 'true');

    await dialog.getByLabel('Name').fill(name);
    await url.fill('https://hooks.example.test/a11y');
    await page.getByTestId('emforms-connect-save').focus();
    await page.keyboard.press('Enter');
    // the one-time secret step takes focus
    await expect(page.getByTestId('emforms-signing-secret')).toBeVisible();
    await expect(dialog.locator(':focus')).toHaveCount(1);
    expect(await violations(page)).toEqual([]);
    await page.getByTestId('emforms-secret-done').focus();
    await page.keyboard.press('Enter');

    // focus lands on the new connection's actions
    const actions = page.getByRole('button', { name: `Actions for ${name}` });
    await expect(actions).toBeFocused();
    expect(await violations(page)).toEqual([]);

    await page.keyboard.press('Enter');
    await page.getByRole('menuitem', { name: 'Test connection' }).click();
    await expect(page.locator('[role=status]').filter({ hasText: `${name}:` })).toBeVisible();
    await expect(actions).toBeFocused();

    await actions.focus();
    await page.keyboard.press('Enter');
    await page.getByRole('menuitem', { name: 'Delete…' }).click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Delete connection' }).click();
    await expect(page.getByText(`Deleted “${name}”.`)).toBeVisible();
    await expect(add).toBeFocused();
  });
}

/** Node playground database (the reconnect test edits it; other playgrounds skip that test). */
const NODE_DB =
  process.env.EMFORMS_NODE_DB ?? fileURLToPath(new URL('../../playgrounds/node/data.db', import.meta.url));

/** Marks one connection as needing its secret again (what a replaced vault key does). */
function markReconnect(label: string): boolean {
  const db = new DatabaseSync(NODE_DB);
  try {
    const rows = db
      .prepare(`SELECT id, data FROM _plugin_storage WHERE plugin_id = 'emforms' AND collection = 'connections'`)
      .all() as Array<{ id: string; data: string }>;
    const row = rows.find((r) => (JSON.parse(r.data) as { label: string }).label === label);
    if (!row) return false;
    const doc = {
      ...JSON.parse(row.data),
      status: 'reconnect',
      lastError: { code: 'VAULT_KEY_REPLACED', message: 'e2e' },
    };
    db.prepare(
      `UPDATE _plugin_storage SET data = ? WHERE plugin_id = 'emforms' AND collection = 'connections' AND id = ?`,
    ).run(JSON.stringify(doc), row.id);
    return true;
  } finally {
    db.close();
  }
}

test('re-enter a secret after a key change, by keyboard', async ({ page, baseURL }) => {
  // two cold admin loads (it must reload to prove what the server kept); one dev load can take ~6 s on a CI runner
  test.slow();
  test.skip(
    new URL(baseURL ?? 'http://x').port !== new URL(process.env.EMFORMS_NODE_URL ?? 'http://localhost:4500').port,
    'Node playground only',
  );
  const name = `QA reconnect ${Date.now().toString(36)}`;
  await dismissWelcome(page);
  await page.goto(
    `/_emdash/api/setup/dev-bypass?redirect=${encodeURIComponent('/_emdash/admin/plugins/emforms/integrations')}`,
  );
  await expect(page.getByTestId('emforms-add-connection')).toBeVisible({ timeout: 12_000 });
  test.skip(await page.getByText('Saved secrets are not available').isVisible(), 'no EMDASH_ENCRYPTION_KEY');
  await page.getByTestId('emforms-add-connection').click();
  await page.getByRole('button', { name: 'Connect Webhooks', exact: true }).click();
  await page.getByRole('dialog').getByLabel('Name').fill(name);
  await page.getByRole('dialog').getByLabel('Webhook URL').fill('https://hooks.example.test/reconnect');
  await page.getByTestId('emforms-connect-save').click();
  await page.getByTestId('emforms-secret-done').click();
  expect(markReconnect(name)).toBe(true);

  await page.reload();
  const reenter = page.getByRole('button', { name: 'Re-enter secrets' });
  await expect(reenter).toBeVisible({ timeout: 12_000 });
  await reenter.focus();
  await page.keyboard.press('Enter');
  // other leftover broken connections may come first: re-enter each one
  for (let i = 0; i < 10 && (await page.getByRole('dialog').count()); i += 1) {
    const dialog = page.getByRole('dialog');
    await expect(dialog.locator('input:focus')).toHaveCount(1);
    expect(await violations(page)).toEqual([]);
    await page.keyboard.type('https://hooks.example.test/reconnect-again');
    await dialog.locator('button[type=submit]').focus();
    await page.keyboard.press('Enter');
    await expect(dialog.locator('input'))
      .toHaveCount(0, { timeout: 5_000 })
      .catch(() => undefined);
    if (await page.getByTestId('emforms-secret-done').count()) await page.getByTestId('emforms-secret-done').click();
  }
  await expect(page.locator('[role=status]').filter({ hasText: 'Saved “' })).toBeVisible();
  await expect(page.locator(':focus')).toHaveAttribute('aria-label', /^Actions for /);
});
