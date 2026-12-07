/**
 * Admin Journey (node playground, dev server)
 *
 * Create a form from a template → edit → publish → visitors send it on /f/[slug] (no JS) and on a page with <Form>
 * (JS) → entries arrive → mark spam → Not spam → export CSV. Ports: EMFORMS_NODE_URL / EMFORMS_CF_URL.
 */

/**
 * External Dependencies
 */
import { readFile } from 'node:fs/promises';
import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';

test.skip(process.env.EMFORMS_E2E_PROD === '1', 'dev-bypass answers 403 on production builds');
test.describe.configure({ mode: 'serial' });

/** Admin base of our plugin. */
const ADMIN = '/_emdash/admin/plugins/emforms';

/** Shared state across the serial steps. */
const state = { formId: '', slug: '', title: `Contact ${Date.now().toString(36)}` };

let page: Page;

/** Closes EmDash's first-run welcome dialog when it shows. */
async function dismissWelcome(p: Page): Promise<void> {
  const button = p.getByRole('button', { name: 'Get Started' });
  if (await button.isVisible().catch(() => false)) await button.click();
}

/** Runs axe on our page root only (EmDash chrome is not ours). */
async function expectNoA11yViolations(p: Page): Promise<void> {
  const result = await new AxeBuilder({ page: p })
    .include('.emf-admin-page')
    .exclude('[data-base-ui-focus-guard]')
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
    .analyze();
  const serious = result.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
  expect(
    serious.map(
      (v) =>
        `${v.id}: ${v.nodes.map((n) => `${n.target.join(' ')} ${n.html.slice(0, 160)} ${n.failureSummary ?? ''}`).join(', ')}`,
    ),
  ).toEqual([]);
}

test.beforeAll(async ({ browser }) => {
  page = await (await browser.newContext()).newPage();
  await page.goto('/_emdash/api/setup/dev-bypass?redirect=/_emdash/admin/plugins/emforms');
  // First admin load in dev compiles the admin bundle.
  await page.getByTestId('emforms-forms-page').waitFor({ timeout: 12_000 });
  await dismissWelcome(page);
});

// First dev requests compile the public pages; warm each once so the steps stay inside their own timeouts.
test.beforeAll(async () => {
  await page.request.get('/f/__emforms_warm', { timeout: 14_000 });
});

test.beforeAll(async () => {
  await page.request.get('/embed/__emforms_warm', { timeout: 14_000 });
});

/** Fills the Contact template questions. */
async function fillContact(p: Page, name: string, email: string, message: string): Promise<void> {
  await p.getByLabel(/Your full name/).fill(name);
  await p.getByLabel(/Email/).fill(email);
  await p.getByLabel(/Message/).fill(message);
}

test.afterAll(async () => {
  await page?.context().close();
});

test('creates a form from the Contact template', async () => {
  await page.goto(ADMIN);
  await dismissWelcome(page);
  // a full admin load, like every other spec's first wait (the 3 s expect default is too short for a dev load)
  await expect(page.getByTestId('emforms-forms-page')).toBeVisible({ timeout: 12_000 });
  await expectNoA11yViolations(page);
  const newForm = page.getByTestId('emforms-new-form');
  if (await newForm.isVisible()) await newForm.click();
  await page.getByTestId('emforms-template-core/contact').first().click();
  await page.getByTestId('emforms-new-form-title').fill(state.title);
  await page.getByTestId('emforms-create-form').click();
  await page.waitForURL(/\/edit\?form=frm_/);
  state.formId = new URL(page.url()).searchParams.get('form') ?? '';
  await expect(page.getByTestId('emforms-outline-row')).toHaveCount(4);
});

test('edits a question, turns off the fill-time check and autosaves', async () => {
  await page.getByTestId('emforms-outline-select').first().click();
  await page.getByTestId('emforms-field-label').fill('Your full name');
  await expect(page.getByTestId('emforms-save-state')).toHaveAttribute('data-state', 'saved', { timeout: 6000 });
  // A test robot fills the form in under 2 s, which the default spam check would file as spam.
  await page.getByTestId('emforms-tab-settings').click();
  await page.getByRole('button', { name: 'Spam protection' }).click();
  await page.getByLabel('Minimum fill time (seconds)').fill('0');
  await expect(page.getByTestId('emforms-save-state')).toHaveAttribute('data-state', 'saved', { timeout: 6000 });
  await page.getByTestId('emforms-tab-build').click();
  await expect(page.getByTestId('emforms-outline-select').first()).toHaveAccessibleName(/Your full name/);
  await expectNoA11yViolations(page);
});

test('publishes version 1', async () => {
  await page.getByTestId('emforms-publish').click();
  await page.getByTestId('emforms-confirm').click();
  await expect(page.getByTestId('emforms-announcer')).toHaveText('Published version 1');
  await page.getByTestId('emforms-tab-share').click();
  state.slug = (await page.getByTestId('emforms-share-url').inputValue()).split('/f/')[1] ?? '';
  expect(state.slug).toMatch(/^contact-/);
});

test('a visitor without JavaScript sends the form on the /f/[slug] page', async ({ browser }) => {
  const visitor = await browser.newContext({ javaScriptEnabled: false });
  const p = await visitor.newPage();
  await p.goto(`/f/${state.slug}`);
  await fillContact(p, 'Lena Example', 'lena@example.test', '=SUM(1,2)');
  await p.getByRole('button', { name: 'Submit' }).click();
  await expect(p).toHaveURL(/emf=ok/);
  await expect(p.locator('[data-emf-ending-view]')).toContainText('Thanks');
  await visitor.close();
});

test('a visitor with JavaScript sends it from a page with <Form>', async ({ browser }) => {
  const visitor = await browser.newContext();
  const p = await visitor.newPage();
  await p.goto(`/embed/${state.slug}`);
  await fillContact(p, 'Omar Example', 'omar@example.test', 'Hello from the embed');
  await p.getByRole('button', { name: 'Submit' }).click();
  // JS path: the ending shows in place, with the recalled name.
  await expect(p.locator('[data-emf-ending-view]')).toContainText('Thanks, Omar Example!');
  expect(new URL(p.url()).pathname).toBe(`/embed/${state.slug}`);
  await visitor.close();
});

test('sees both entries in the inbox and marks one as spam', async () => {
  await page.goto(`${ADMIN}/entries?form=${state.formId}`);
  await dismissWelcome(page);
  await expect(page.getByTestId('emforms-entry-row').filter({ hasText: 'Omar Example' })).toBeVisible({
    timeout: 12_000,
  });
  const row = page.getByTestId('emforms-entry-row').filter({ hasText: 'Lena Example' });
  await expect(row).toBeVisible();
  await expectNoA11yViolations(page);
  await row.getByTestId('emforms-entry-open').click();
  const drawer = page.getByTestId('emforms-entry-drawer');
  await expect(drawer.getByText('lena@example.test')).toBeVisible();
  await drawer.getByTestId('emforms-drawer-spam').click();
  await expect(page.getByTestId('emforms-entries-status')).toHaveText('1 moved to spam.');
  await page.keyboard.press('Escape');
  await expect(drawer).toHaveCount(0);
  await expect(page.getByTestId('emforms-entry-row').filter({ hasText: 'Lena Example' })).toHaveCount(0);
});

test('finds it in Spam and moves it back with Not spam', async () => {
  await page.getByTestId('emforms-folder-spam').click();
  const row = page.getByTestId('emforms-entry-row').filter({ hasText: 'Lena Example' });
  await expect(row).toBeVisible();
  await row.getByTestId('emforms-entry-open').click();
  await page.getByTestId('emforms-drawer-not-spam').click();
  await expect(page.getByText('Send the notifications now')).toBeVisible();
  await page.getByTestId('emforms-confirm').click();
  await expect(page.getByTestId('emforms-entries-status')).toHaveText('1 moved to the inbox.');
  await page.keyboard.press('Escape');
  await page.getByTestId('emforms-folder-inbox').click();
  await expect(page.getByTestId('emforms-entry-row').filter({ hasText: 'Lena Example' })).toBeVisible();
});

test('exports the inbox as CSV with the formula guard', async () => {
  await page.getByTestId('emforms-export').click();
  const download = page.waitForEvent('download');
  await page.getByTestId('emforms-export-start').click();
  const file = await (await download).path();
  const csv = await readFile(file, 'utf8');
  expect(csv).toContain('Lena Example');
  expect(csv).toContain('Omar Example');
  expect(csv).toContain('01 Your full name');
  expect(csv).toContain("'=SUM(1,2)");
  expect(csv).not.toMatch(/,=SUM/);
  await expect(page.getByTestId('emforms-export-status')).toContainText('2 entries exported');
});
