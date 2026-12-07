/**
 * Form Block Picker + Old Link Redirect (node playground, dev server)
 *
 * An editor inserts the Form block and picks a form from the list; a live form's old /f/ link forwards after
 * "Change link". Ports: EMFORMS_NODE_URL / EMFORMS_CF_URL.
 */

/**
 * External Dependencies
 */
import { expect, type Page, test } from '@playwright/test';

test.skip(process.env.EMFORMS_E2E_PROD === '1', 'dev-bypass answers 403 on production builds');
test.describe.configure({ mode: 'serial' });

/** Shared state across the serial steps. */
const state = { id: '', revision: '', slug: '', title: `Block ${Date.now().toString(36)}` };

let page: Page;

/** Calls one emforms admin route from the signed-in page; returns `data`. */
async function admin<T>(name: string, body: unknown): Promise<T> {
  const res = await page.evaluate(
    async ([n, b]) => {
      const r = await fetch(`/_emdash/api/plugins/emforms/${n}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-emdash-request': '1' },
        body: JSON.stringify(b),
      });
      return { status: r.status, json: await r.json() };
    },
    [name, body] as const,
  );
  expect(res.status, `${name}: ${JSON.stringify(res.json)}`).toBeLessThan(300);
  return (res.json as { data: T }).data;
}

test.beforeAll(async ({ browser }) => {
  page = await (await browser.newContext()).newPage();
  await page.goto('/_emdash/api/setup/dev-bypass?redirect=/_emdash/admin/plugins/emforms');
  await page.getByTestId('emforms-forms-page').waitFor({ timeout: 12_000 });
  const button = page.getByRole('button', { name: 'Get Started' });
  if (await button.isVisible().catch(() => false)) await button.click();
  const made = await admin<{ id: string; revision: string }>('forms/create', {
    title: state.title,
    template: 'core/contact',
  });
  const out = await admin<{ revision: string }>('forms/publish', made);
  const rows = await page.evaluate(async () => {
    const r = await fetch('/_emdash/api/plugins/emforms/forms/list', { headers: { 'x-emdash-request': '1' } });
    return ((await r.json()) as { data: Array<{ id: string; slug: string }> }).data;
  });
  Object.assign(state, { id: made.id, revision: out.revision, slug: rows.find((r) => r.id === made.id)?.slug ?? '' });
});

test('the Form block lists published forms and stores the pick', async () => {
  await page.goto('/_emdash/admin/content/pages/new');
  const editor = page.locator('[contenteditable="true"]').first();
  await editor.click();
  await page.keyboard.type('/form');
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog', { name: 'Insert Form' });
  await dialog.getByRole('combobox').click();
  await page.getByRole('option', { name: state.title, exact: true }).click();
  await dialog.getByRole('button', { name: 'Insert' }).click();
  await expect(editor).toContainText(state.id);
});

test('after Change link, the old /f/ link forwards to the new one', async () => {
  const next = `${state.slug}-moved`;
  await admin('forms/save-draft', { id: state.id, revision: state.revision, slug: next });
  const old = await page.request.get(`/f/${state.slug}`, { maxRedirects: 0 });
  expect(old.status()).toBe(302);
  expect(old.headers().location).toBe(`/f/${next}`);
  expect((await page.request.get(`/f/${next}`)).status()).toBe(200);
});
