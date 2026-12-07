/**
 * Engine E2E: no-JS + JS submit, spam, draft round trip, upload, cross-origin 403 (both playgrounds)
 *
 * Needs a running playground; the global setup seeds the `contact` form.
 */

/**
 * External Dependencies
 */
import { type APIRequestContext, expect, type Page, test } from '@playwright/test';

/**
 * Internal Dependencies
 */
import { entriesNamed } from './db';
import { E2E_FORM_ID } from './seed';

/** Route base. */
const API = '/_emdash/api/plugins/emforms';

/** Unique visitor name per test run. */
const uniq = (label: string) => `${label} ${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

/** Reads the SSR token from the rendered page. */
async function ssrToken(request: APIRequestContext): Promise<string> {
  const res = await request.get(`${API}/render?form=contact`);
  const body = (await res.json()) as { data: { token: string } };
  return body.data.token;
}

/** Fills and sends the no-JS form. */
async function fillAndSend(page: Page, name: string, email: string, message = ''): Promise<void> {
  await page.fill('input[name="q_name"]', name);
  await page.fill('input[name="q_email"]', email);
  if (message) await page.fill('textarea[name="q_msg"]', message);
  await page.click('button[type="submit"]');
}

test.describe('no JS', () => {
  test.use({ javaScriptEnabled: false });

  test('stores an entry and shows the ending on the same page', async ({ page, baseURL }) => {
    const name = uniq('NoJs');
    await page.goto('/contact');
    await fillAndSend(page, name, 'nojs@example.test');
    await expect(page).toHaveURL(/\/contact\?emf=ok/);
    await expect(page.locator('[data-emf-ending-view]')).toBeVisible();
    expect(entriesNamed(baseURL ?? '', name).map((e) => e.status)).toEqual(['new']);
  });

  test('a reject comes back pre-filled on the never-cached /f/ page and the fix is stored once', async ({
    page,
    baseURL,
  }) => {
    const name = uniq('Draft');
    await page.goto('/contact');
    // The browser honours `maxlength`; drop it like an old or tampered client, so only the server check is left.
    await page.locator('textarea[name="q_msg"]').evaluate((el) => el.removeAttribute('maxlength'));
    await fillAndSend(page, name, 'draft@example.test', 'x'.repeat(60));
    await expect(page).toHaveURL(/\/f\/contact\?emf_d=/);
    const res = await page.request.get(page.url());
    expect(res.headers()['cache-control']).toContain('no-store');
    await expect(page.locator('input[name="q_name"]')).toHaveValue(name);
    await expect(page.locator('[role="alert"]')).toContainText('Message');
    expect(entriesNamed(baseURL ?? '', name)).toHaveLength(0);
    await page.fill('textarea[name="q_msg"]', 'short now');
    await page.click('button[type="submit"]');
    await expect(page).toHaveURL(/\/contact\?emf=ok/);
    expect(entriesNamed(baseURL ?? '', name)).toHaveLength(1);
  });

  test('a filled honeypot is kept as spam and the visitor sees the normal ending', async ({ page, baseURL }) => {
    const name = uniq('Bot');
    await page.goto('/contact');
    await page.locator('input[name="_hp"]').fill('i am a bot', { force: true });
    await fillAndSend(page, name, 'bot@example.test');
    await expect(page).toHaveURL(/\/contact\?emf=ok/);
    expect(entriesNamed(baseURL ?? '', name).map((e) => [e.status, e.spamReason])).toEqual([['spam', 'honeypot']]);
  });
});

test.describe('JS path', () => {
  test('JSON submit keeps one entry per idemKey and answers field errors with 422', async ({ request, baseURL }) => {
    const name = uniq('Js');
    const token = await ssrToken(request);
    const body = {
      token,
      idemKey: `e2e-${Date.now()}-0123456789`,
      back: '/contact',
      answers: { q_name: name, q_email: 'js@example.test' },
    };
    const headers = { 'content-type': 'application/json', 'x-emdash-request': '1' };
    const first = await request.post(`${API}/submit`, { headers, data: body });
    expect(first.status()).toBe(200);
    expect(await first.json()).toMatchObject({ ok: true });
    await request.post(`${API}/submit`, { headers, data: body });
    expect(entriesNamed(baseURL ?? '', name)).toHaveLength(1);
    const bad = await request.post(`${API}/submit`, {
      headers,
      data: { ...body, idemKey: `e2e-bad-${Date.now()}-01234`, answers: { q_name: '' } },
    });
    expect(bad.status()).toBe(422);
  });

  test('upload then submit attaches the file', async ({ request, baseURL }) => {
    const name = uniq('Upload');
    const token = (await (await request.post(`${API}/token`, { data: { form: E2E_FORM_ID, rev: 1 } })).json()) as {
      data: { token: string };
    };
    const up = await request.post(`${API}/upload?field=q_cv`, {
      headers: {
        'content-type': 'application/pdf',
        'x-emforms-token': token.data.token,
        'x-emforms-filename': 'cv.pdf',
      },
      data: Buffer.from('%PDF-1.4\n% e2e\n'),
    });
    expect(up.status()).toBe(200);
    const { data } = (await up.json()) as { data: { uploadId: string } };
    const res = await request.post(`${API}/submit`, {
      headers: { 'content-type': 'application/json' },
      data: {
        token: token.data.token,
        idemKey: `e2e-up-${Date.now()}-0123`,
        answers: { q_name: name, q_email: 'up@example.test', q_cv: [data.uploadId] },
      },
    });
    expect(res.status()).toBe(200);
    expect(entriesNamed(baseURL ?? '', name)[0]?.files.map((f) => f.filename)).toEqual(['cv.pdf']);
  });

  test('a browser post from another origin gets 403 before our code runs', async ({ request }) => {
    const res = await request.post(`${API}/submit`, {
      headers: { origin: 'http://evil.example.test', 'content-type': 'application/x-www-form-urlencoded' },
      data: 'q_name=x',
    });
    expect(res.status()).toBe(403);
  });
});

test('query counts per public route stay inside the budget (Server-Timing db.count)', async ({ request }, info) => {
  /** db.count from Server-Timing (all D1/SQLite statements of the request). */
  const count = (h: Record<string, string>) => Number(/db\.count;dur=(\d+)/.exec(h['server-timing'] ?? '')?.[1] ?? 0);
  const token = await ssrToken(request);
  const counts: Record<string, number> = {};
  await request.get(`${API}/render?form=contact`);
  counts.render = count((await request.get(`${API}/render?form=contact`)).headers());
  counts.token = count((await request.post(`${API}/token`, { data: { form: E2E_FORM_ID, rev: 1 } })).headers());
  counts.events = count(
    (
      await request.post(`${API}/events`, {
        headers: { 'content-type': 'text/plain' },
        data: JSON.stringify({ token, events: [{ name: 'view', formId: E2E_FORM_ID }] }),
      })
    ).headers(),
  );
  counts.upload = count(
    (
      await request.post(`${API}/upload?field=q_cv`, {
        headers: { 'x-emforms-token': token, 'x-emforms-filename': 'b.pdf' },
        data: Buffer.from('%PDF-1.4\n'),
      })
    ).headers(),
  );
  counts.submit = count(
    (
      await request.post(`${API}/submit`, {
        headers: { 'content-type': 'application/json' },
        data: {
          token,
          idemKey: `e2e-count-${Date.now()}-01`,
          answers: { q_name: uniq('Count'), q_email: 'c@example.test' },
        },
      })
    ).headers(),
  );
  info.annotations.push({ type: 'db.count', description: JSON.stringify(counts) });
  // Totals include EmDash's own per-request queries; plugin budgets are asserted in the integration tests.
  expect(counts.submit).toBeLessThanOrEqual(30);
});
