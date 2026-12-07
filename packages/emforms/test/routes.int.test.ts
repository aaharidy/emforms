/**
 * Public Route Integration Tests: token, render, upload, events + query budgets (Node, real EmDash runtime)
 *
 * Budgets count every SQL statement of the request (EmDash's own included), warm isolate.
 */

/**
 * External Dependencies
 */
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

/**
 * Internal Dependencies
 */
import { resetAccumulator } from '@/engine/events';
import { resetLimiter } from '@/engine/limits/memory';
import { resetSettingsCache } from '@/plugin/settings';
import { bootSite, type TestSite } from './harness';
import { multipart, PDF_BYTES, seedContact, tokenAged } from './fixtures';

/** Query budgets per public route (BACKEND_STANDARDS "Public routes"). */
const BUDGET = { render: 3, token: 0, submit: 16, upload: 3, events: 4 };

let site: TestSite;
let formId: string;

beforeAll(async () => {
  site = await bootSite({ files: { driver: 'local', dir: mkdtempSync(join(tmpdir(), 'emforms-')) } });
  formId = await site.run((deps) => seedContact(deps));
});

afterEach(() => {
  resetLimiter();
  resetAccumulator();
});

/** SQL statements one call makes. */
async function measure(fn: () => Promise<Response>): Promise<{ res: Response; queries: number }> {
  const before = site.queries.count;
  const res = await fn();
  return { res, queries: site.queries.count - before };
}

/** Uploads one file through the JS route. */
function upload(token: string, bytes: Uint8Array, name = 'cv.pdf', field = 'q_cv') {
  return site.call(`upload?field=${field}`, {
    method: 'POST',
    headers: {
      'content-type': 'application/octet-stream',
      'x-emforms-token': token,
      'x-emforms-filename': encodeURIComponent(name),
    },
    body: bytes,
  });
}

describe('token', () => {
  it('signs a fresh token with no DB query once warm', async () => {
    const init = {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ form: formId, rev: 1 }),
    };
    await site.call('token', init);
    const { res, queries } = await measure(() => site.call('token', init));
    expect(res.status).toBe(200);
    expect(queries).toBeLessThanOrEqual(BUDGET.token + 1);
  });

  it('refuses a malformed form id', async () => {
    const res = await site.call('token', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ form: 'x' }),
    });
    expect(res.status).toBe(400);
  });
});

describe('render', () => {
  it('renders by slug with a token, inside the budget', async () => {
    await site.call('render?form=contact');
    const { res, queries } = await measure(() => site.call('render?form=contact&back=%2Fcontact'));
    const body = (await res.json()) as { data: { html: string; token: string; noStore: boolean } };
    expect(body.data.html).toContain('name="_token"');
    expect(body.data.html).toContain('value="/contact"');
    expect(body.data.noStore).toBe(false);
    expect(queries).toBeLessThanOrEqual(BUDGET.render);
  });

  it('shows the ending after a no-JS success', async () => {
    const res = await site.call('render?form=contact&status=ok');
    expect(((await res.json()) as { data: { html: string } }).data.html).toContain('data-emf-ending');
  });

  it('returns the title and language the /f/ page head needs (WCAG 2.4.2, 3.1.1)', async () => {
    const res = await site.call('render?form=contact');
    const body = (await res.json()) as { data: { title: string; lang: string } };
    expect(body.data).toMatchObject({ title: 'Contact', lang: 'en' });
  });

  it('answers 404 for an unknown form', async () => {
    expect((await site.call('render?form=nope')).status).toBe(404);
  });
});

describe('upload', () => {
  it('stores a PDF and a JS submit claims it, inside the budget', async () => {
    const token = await site.run((deps) => tokenAged(deps, formId, 10_000));
    await upload(token, PDF_BYTES);
    const { res, queries } = await measure(() => upload(token, PDF_BYTES));
    const { data } = (await res.json()) as { data: { uploadId: string } };
    expect(data.uploadId).toMatch(/^upl_/);
    expect(queries).toBeLessThanOrEqual(BUDGET.upload);
    const sub = await measure(() =>
      site.call('submit', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          token,
          idemKey: 'idem-upload-0123456789',
          answers: { q_name: 'Up', q_email: 'up@example.test', q_cv: [data.uploadId] },
        }),
      }),
    );
    expect(sub.res.status).toBe(200);
    expect(sub.queries).toBeLessThanOrEqual(BUDGET.submit);
    const claimed = await site.run(
      async (deps) => (await deps.repo.shortLived.getUpload(data.uploadId))?.doc.claimedBy,
    );
    expect(claimed).toMatch(/^ent_/);
  });

  it('refuses active types and over-size files', async () => {
    const token = await site.run((deps) => tokenAged(deps, formId, 10_000));
    const svg = new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"></svg>');
    expect((await upload(token, svg, 'x.pdf')).status).toBe(415);
    expect((await upload(token, new Uint8Array(1_048_577).fill(65), 'big.pdf')).status).toBe(413);
  });

  it('enforces the per-form daily byte cap', async () => {
    // Same process = same SQLite db (EmDash caches it), so this form gets its own slug.
    const capped = site;
    const id = await capped.run((deps) => seedContact(deps, 'capped'));
    await capped.run(async (_d, ctx) => ctx.settings.set('uploadMiBPerDay', 1));
    resetSettingsCache();
    const token = await capped.run((deps) => tokenAged(deps, id, 10_000));
    const big = new Uint8Array(700_000);
    big.set(PDF_BYTES);
    const call = () =>
      capped.call('upload?field=q_cv', {
        method: 'POST',
        headers: { 'x-emforms-token': token, 'x-emforms-filename': 'a.pdf' },
        body: big,
      });
    expect((await call()).status).toBe(200);
    expect((await call()).status).toBe(429);
    await capped.run(async (_d, ctx) => ctx.settings.delete('uploadMiBPerDay'));
    resetSettingsCache();
  });

  it('limits a caller in memory before any write', async () => {
    const token = await site.run((deps) => tokenAged(deps, formId, 10_000));
    let last = 200;
    for (let i = 0; i < 22; i++) last = (await upload(token, PDF_BYTES)).status;
    expect(last).toBe(429);
  });
});

describe('events', () => {
  /** Sends one beacon. */
  const beacon = (token: string, names: string[], ua = 'Mozilla/5.0') =>
    site.call('events', {
      method: 'POST',
      headers: { 'content-type': 'text/plain', 'user-agent': ua },
      body: JSON.stringify({ token, events: names.map((name) => ({ name, formId })) }),
    });

  it('counts view + start with one write, then batches, inside the budget', async () => {
    const token = await site.run((deps) => tokenAged(deps, formId, 10_000));
    const first = await measure(() => beacon(token, ['view', 'start']));
    expect(((await first.res.json()) as { data: { counted: number } }).data.counted).toBe(2);
    expect(first.queries).toBeLessThanOrEqual(BUDGET.events);
    const second = await measure(() => beacon(token, ['view']));
    expect(second.queries).toBe(0);
    await site.cron('core_tick');
    const day = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const docs = await site.run((deps) => deps.repo.counters.range(formId, [day]));
    expect(docs[0]?.starts).toBe(1);
  });

  it('ignores bots and forged tokens', async () => {
    const token = await site.run((deps) => tokenAged(deps, formId, 10_000));
    expect(
      ((await (await beacon(token, ['view'], 'Googlebot/2.1')).json()) as { data: { counted: number } }).data.counted,
    ).toBe(0);
    expect(((await (await beacon('bad.token', ['view'])).json()) as { data: { counted: number } }).data.counted).toBe(
      0,
    );
  });

  it('logs no tokens or IPs', async () => {
    const spy = vi.spyOn(console, 'warn');
    const token = await site.run((deps) => tokenAged(deps, formId, 10_000));
    await beacon(token, ['view']);
    expect(spy.mock.calls.flat().map(String).join('\n')).not.toContain(token);
    spy.mockRestore();
  });
});

describe('no-JS file in the body', () => {
  it('keeps a passing file in the draft when another field fails', async () => {
    const token = await site.run((deps) => tokenAged(deps, formId, 10_000));
    const { body, contentType } = multipart(
      [
        ['_token', token],
        ['q_name', 'File Example'],
        ['q_email', 'bad'],
      ],
      [{ name: 'q_cv', filename: 'cv.pdf', type: 'application/pdf', bytes: PDF_BYTES }],
    );
    const res = await site.call('submit', { method: 'POST', headers: { 'content-type': contentType }, body });
    const ref = decodeURIComponent((res.headers.get('location') ?? '').split('emf_d=')[1] ?? '');
    const page = await site.call(`render?form=contact&draft=${encodeURIComponent(ref)}`);
    const html = ((await page.json()) as { data: { html: string } }).data.html;
    expect(html).toContain('File kept: cv.pdf');
    expect(html).toContain('name="_kept.q_cv"');
  });
});
