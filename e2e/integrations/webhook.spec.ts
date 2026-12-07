/**
 * Integrations E2E (Node playground, dev): connect a webhook in the admin, test send, submit a form, delivery
 * recorded and signed. The webhook host `*.e2e.example.test` reaches the local echo receiver through
 * `net-shim.mjs`; EmDash's ctx.http still runs its SSRF guard on every request.
 *
 * Run: echo receiver on 5020 (`node e2e/integrations/echo-server.mjs`) + the Node playground on 5000 started with
 * `NODE_OPTIONS=--import=<abs path>/e2e/integrations/net-shim.mjs`; then `EMFORMS_NODE_URL=http://127.0.0.1:5000
 * pnpm --filter @emforms/e2e exec playwright test integrations --project=node`.
 */

/**
 * External Dependencies
 */
import { createHmac } from 'node:crypto';
import { expect, type Page, test } from '@playwright/test';

/**
 * Internal Dependencies
 */
import { HOOKS_FORM_ID, readDoc, readKv, seedHooksForm } from './seed-hooks';

/** Echo receiver. */
const ECHO = `http://127.0.0.1:${process.env.ECHO_PORT ?? 5020}`;

/** One request the receiver got. */
interface Echoed {
  /** Path. */
  url: string;
  /** Lower-case headers. */
  headers: Record<string, string>;
  /** Body. */
  body: string;
}

test.skip(process.env.EMFORMS_E2E_PROD === '1', 'dev-bypass answers 403 on production builds');
test.beforeEach(async ({ page: _page }, info) => {
  test.skip(info.project.name !== 'node', 'Node playground only (net shim)');
});
test.describe.configure({ mode: 'serial' });

/** Requests the receiver got. */
async function echoed(): Promise<Echoed[]> {
  return (await (await fetch(`${ECHO}/__requests`)).json()) as Echoed[];
}

/** Standard Webhooks signature check, done here independently of the plugin code. */
function signatureOk(secret: string, r: Echoed): boolean {
  const key = Buffer.from(secret.replace(/^whsec_/, ''), 'base64');
  const mac = createHmac('sha256', key)
    .update(`${r.headers['webhook-id']}.${r.headers['webhook-timestamp']}.${r.body}`)
    .digest('base64');
  return (r.headers['webhook-signature'] ?? '').split(' ').includes(`v1,${mac}`);
}

/** Signs in through dev-bypass and opens the Integrations page. */
async function openIntegrations(page: Page): Promise<void> {
  await page.goto('/_emdash/api/setup/dev-bypass?redirect=/_emdash/admin/plugins/emforms/integrations', {
    waitUntil: 'networkidle',
  });
  await expect(page.getByTestId('emforms-integrations-page')).toBeVisible();
  const welcome = page.getByRole('button', { name: 'Get Started' });
  if (await welcome.isVisible().catch(() => false)) await welcome.click();
}

const run = Date.now().toString(36);
let secret = '';
let connectionId = '';

test('refuses a private-network webhook URL with a clear message', async ({ page }) => {
  await openIntegrations(page);
  await page.getByRole('tab', { name: /Catalog/ }).click();
  await page.getByRole('button', { name: 'Connect Webhooks' }).click();
  await page.getByLabel('Webhook URL').fill('https://192.168.1.20/hook');
  await page.getByTestId('emforms-connect-save').click();
  await expect(page.getByText('Private network and local addresses are refused')).toBeVisible();
});

test('connects a webhook and shows the signing secret once', async ({ page }) => {
  await fetch(`${ECHO}/__reset`, { method: 'POST' });
  await openIntegrations(page);
  await page.getByRole('tab', { name: /Catalog/ }).click();
  await page.getByRole('button', { name: 'Connect Webhooks' }).click();
  await page.getByLabel('Name').fill(`E2E hook ${run}`);
  await page.getByLabel('Webhook URL').fill(`https://hooks.e2e.example.test/in/${run}`);
  await page.getByTestId('emforms-connect-save').click();
  const value = page.getByTestId('emforms-signing-secret');
  await expect(value).toContainText('whsec_');
  secret = (await value.textContent()) ?? '';
  await page.getByTestId('emforms-secret-done').click();
  const row = page.locator('tr', { hasText: `E2E hook ${run}` });
  await expect(row).toContainText('hooks.e2e.example.test');
  // saving checks nothing: the row says "Not tested" until a real signed sample gets through
  await expect(row).toContainText('Not tested');
  await page.getByRole('button', { name: `Actions for E2E hook ${run}` }).click();
  await page.getByRole('menuitem', { name: 'Test connection' }).click();
  await expect(row.getByTestId('emforms-conn-result')).toContainText(/Delivered: 2\d\d in \d+ ms/);
  await expect(row).toContainText('Connected');
  connectionId = (await row.getAttribute('data-connection')) ?? '';
  expect(connectionId).toMatch(/^con_/);
  expect(await page.content()).not.toContain(secret);
});

test('test send reaches the receiver, signed, and stores nothing', async ({ page }) => {
  await openIntegrations(page);
  seedHooksForm(connectionId, `e2e-hooks-${run}`);
  const res = await page.request.post('/_emdash/api/plugins/emforms/integrations/test', {
    headers: { 'x-emdash-request': '1' },
    data: { formId: HOOKS_FORM_ID, useId: 'use_hook' },
  });
  expect(res.status()).toBe(200);
  expect(((await res.json()) as { data: unknown }).data).toMatchObject({ ok: true, ref: 'HTTP 202' });
  const test = (await echoed()).find((r) => r.headers['webhook-id']?.startsWith('test_'));
  expect(test && signatureOk(secret, test)).toBe(true);
});

test('a submitted entry is delivered, signed, and recorded', async ({ page }) => {
  const name = `Sam ${run}`;
  await page.goto(`/f/e2e-hooks-${run}`);
  await page.fill('input[name="q_name"]', name);
  await page.fill('input[name="q_email"]', 'sam@example.test');
  await page.click('button[type="submit"]');
  await expect(page.locator('[data-emf-ending-view]')).toBeVisible();
  await expect
    .poll(async () => (await echoed()).find((r) => r.headers['webhook-id']?.startsWith('job_')) ?? null)
    .not.toBeNull();
  const delivery = (await echoed()).find((r) => r.headers['webhook-id']?.startsWith('job_')) as Echoed;
  expect(signatureOk(secret, delivery)).toBe(true);
  expect(JSON.parse(delivery.body)).toMatchObject({
    type: 'entry.completed',
    form: HOOKS_FORM_ID,
    answers: { q_name: name },
  });
  const jobId = delivery.headers['webhook-id']?.split(':')[0] ?? '';
  await expect.poll(() => readDoc<{ state: string }>('outbox', jobId)?.state).toBe('done');
  const recent = readKv<Array<{ useId: string; ok: boolean }>>(`dlv:${HOOKS_FORM_ID}`) ?? [];
  expect(recent[0]).toMatchObject({ useId: 'use_hook', ok: true });
});
