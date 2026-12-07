/**
 * Builder Design Fixes (node playground, dev server)
 *
 * Browser-level checks for the builder audit fixes: rows stay inside their pane, panes scroll on their own, an edit
 * survives leaving within a second, an empty notification never blocks saving, and unfinished rules block publish.
 */

/**
 * External Dependencies
 */
import { expect, type Page, test } from '@playwright/test';

test.skip(process.env.EMFORMS_E2E_PROD === '1', 'dev-bypass answers 403 on production builds');
test.describe.configure({ mode: 'serial' });

/** Admin base of our plugin. */
const ADMIN = '/_emdash/admin/plugins/emforms';

let page: Page;
let formId = '';

/** Closes EmDash's first-run welcome dialog when it shows. */
async function dismissWelcome(p: Page): Promise<void> {
  const button = p.getByRole('button', { name: 'Get Started' });
  if (await button.isVisible().catch(() => false)) await button.click();
}

/** Opens the builder of the test form on one tab. */
async function openBuilder(tab = ''): Promise<void> {
  await page.goto(`${ADMIN}/edit?form=${formId}${tab ? `&tab=${tab}` : ''}`);
  await dismissWelcome(page);
  await expect(page.getByTestId('emforms-builder')).toBeVisible({ timeout: 12_000 });
}

test.beforeAll(async ({ browser }) => {
  page = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
  await page.goto(`/_emdash/api/setup/dev-bypass?redirect=${ADMIN}`);
  await page.getByTestId('emforms-forms-page').waitFor({ timeout: 12_000 });
  const res = await page.request.post('/_emdash/api/plugins/emforms/forms/create', {
    headers: { 'content-type': 'application/json', 'X-EmDash-Request': '1' },
    data: { title: `Builder ${Date.now().toString(36)}`, template: 'core/job_application' },
  });
  formId = ((await res.json()) as { data: { id: string } }).data.id;
});

test.afterAll(async () => {
  await page.request.post('/_emdash/api/plugins/emforms/forms/delete', {
    headers: { 'content-type': 'application/json', 'X-EmDash-Request': '1' },
    data: { id: formId },
  });
  await page?.context().close();
});

test('outline rows stay inside the Questions pane and the panes scroll on their own', async () => {
  await openBuilder();
  const pane = await page.locator('.emf-admin-outline').boundingBox();
  const widest = await page
    .getByTestId('emforms-outline-row')
    .evaluateAll((rows) => Math.max(...rows.map((r) => r.getBoundingClientRect().right)));
  expect(pane).not.toBeNull();
  expect(widest).toBeLessThanOrEqual((pane?.x ?? 0) + (pane?.width ?? 0));
  // Select the last question: the settings head stays on screen and the admin page does not scroll.
  const rows = page.getByTestId('emforms-outline-select');
  await rows.nth((await rows.count()) - 1).click();
  const head = await page.locator('#emf-settings-h').boundingBox();
  expect(head?.y ?? -1).toBeGreaterThan(0);
  expect(await page.locator('main').evaluate((m) => m.scrollTop)).toBe(0);
  await expect(page.getByTestId('emforms-preview-stepper')).toContainText('Page 2 of 2');
});

test('an edit made just before leaving is still there after coming back', async () => {
  // two cold admin loads (it must reload to prove what the server kept); one dev load can take ~6 s on a CI runner
  test.slow();
  await openBuilder();
  await page.getByTestId('emforms-outline-select').first().click();
  await page.getByTestId('emforms-field-label').fill('Your full legal name');
  // Leave at once through an EmDash link (not one of ours).
  await page.getByRole('link', { name: 'Dashboard' }).first().click();
  await page.waitForURL(/\/_emdash\/admin\/?$/);
  await openBuilder();
  await page.getByTestId('emforms-outline-select').first().click();
  await expect(page.getByTestId('emforms-field-label')).toHaveValue('Your full legal name');
});

test('a notification with no address shows a field error and other edits still save', async () => {
  await openBuilder('settings');
  await page.getByTestId('emforms-add-notification').first().click();
  const to = page.getByTestId('emforms-notify-to').last();
  await to.fill('');
  await expect(page.getByText(/Add at least one address/)).toBeVisible();
  await expect(page.getByTestId('emforms-save-state')).toHaveAttribute('data-state', 'saved', { timeout: 6000 });
  await expect(page.getByTestId('emforms-save-state')).not.toContainText('Not saved');
});

test('a new rule is quiet until left, and unfinished rules block publishing', async () => {
  await openBuilder('logic');
  await page.getByTestId('emforms-add-rule').click();
  const rule = page.getByTestId('emforms-rule').last();
  await expect(rule.getByText('Pick the question to show.')).toBeHidden();
  await page.getByRole('heading', { name: 'Rules' }).click();
  await expect(rule.getByText('Pick the question to show.')).toBeVisible();
  await page.getByTestId('emforms-publish').click();
  await expect(page.getByTestId('emforms-publish-problems')).toContainText('Pick the question to show.');
  await expect(page.getByTestId('emforms-confirm')).toBeDisabled();
  await page.keyboard.press('Escape');
});

test('an unfinished rule never blocks autosave: a question edit survives a reload', async () => {
  await openBuilder('logic');
  await page.getByTestId('emforms-add-rule').click();
  await page.getByRole('heading', { name: 'Rules' }).click();
  await expect(page.getByTestId('emforms-save-state')).toHaveAttribute('data-state', 'saved', { timeout: 6000 });
  await page.getByRole('link', { name: 'Build', exact: true }).click();
  await page.getByTestId('emforms-outline-select').first().click();
  await page.getByTestId('emforms-field-label').fill('Edited with a rule unfinished');
  await expect(page.getByTestId('emforms-save-state')).toHaveAttribute('data-state', 'saved', { timeout: 6000 });
  await page.reload();
  await page.getByTestId('emforms-outline-select').first().click({ timeout: 12_000 });
  await expect(page.getByTestId('emforms-field-label')).toHaveValue('Edited with a rule unfinished');
});

test('the unfinished rule itself is kept as a draft', async () => {
  await openBuilder('logic');
  await expect(page.getByTestId('emforms-rule').last()).toContainText('Not finished');
  await expect(page.getByTestId('emforms-save-state')).not.toContainText("Couldn't save");
});
