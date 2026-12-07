/**
 * Submit Route Integration Tests (Node, real EmDash runtime on SQLite)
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
import { resetLimiter } from '@/engine/limits/memory';
import { bootSite, type TestSite } from './harness';
import { createField } from '@emforms/schema';
import { createForm, publishForm } from '@/engine/forms';
import { contactDefinition, contactSettings, multipart, PDF_BYTES, seedContact, tokenAged } from './fixtures';

/** Plugin query budget of `submit` (BACKEND_STANDARDS). */
const SUBMIT_BUDGET = 16;

let site: TestSite;
let formId: string;

beforeAll(async () => {
  site = await bootSite({ files: { driver: 'local', dir: mkdtempSync(join(tmpdir(), 'emforms-')) } });
  formId = await site.run((deps) => seedContact(deps));
});

afterEach(() => resetLimiter());

/** Posts a no-JS multipart submit. */
async function postForm(fields: Array<[string, string]>, files: Parameters<typeof multipart>[1] = []) {
  const { body, contentType } = multipart(fields, files);
  return site.call('submit', { method: 'POST', headers: { 'content-type': contentType }, body, settle: true });
}

/** Posts a JS submit. */
async function postJson(body: Record<string, unknown>) {
  return site.call('submit', {
    method: 'POST',
    headers: { 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify(body),
    settle: true,
  });
}

describe('submit (no JS)', () => {
  it('stores the entry, 303s back relative, counts and sends emails', async () => {
    const token = await site.run((deps) => tokenAged(deps, formId, 10_000));
    const res = await postForm(
      [
        ['_token', token],
        ['_back', '/contact'],
        ['q_name', 'Sam Example'],
        ['q_email', 'sam@example.test'],
        ['q_topic', '_other'],
        ['_other.q_topic', 'Press'],
      ],
      [{ name: 'q_cv', filename: 'cv.pdf', type: 'application/pdf', bytes: PDF_BYTES }],
    );
    expect(res.status).toBe(303);
    expect(res.headers.get('location')).toBe(`/contact?emf=ok#emf-${formId}`);
    const page = await site.run((deps) =>
      deps.repo.entries.page({
        formId,
        status: 'new',
        from: '2000-01-01T00:00:00Z',
        to: '2100-01-01T00:00:00Z',
        limit: 10,
      }),
    );
    const entry = page.items[0]?.doc;
    expect(entry?.answers.q_topic).toBe('other:Press');
    expect(entry?.files[0]?.filename).toBe('cv.pdf');
    expect(entry?.schemaVersion).toBe(1);
    expect(site.mails.map((m) => m.to).sort()).toEqual(['owner@example.test', 'sam@example.test']);
    expect(site.mails.find((m) => m.to === 'owner@example.test')?.subject).toBe('New message from Sam Example');
  });

  it('keeps answers in a draft and 303s to /f/<slug> on a validation reject', async () => {
    const token = await site.run((deps) => tokenAged(deps, formId, 10_000));
    const res = await postForm([
      ['_token', token],
      ['_back', '/contact'],
      ['q_name', 'Sam Example'],
      ['q_email', 'not-an-email'],
    ]);
    expect(res.status).toBe(303);
    const location = res.headers.get('location') ?? '';
    expect(location).toMatch(/^\/f\/contact\?emf_d=/);
    const ref = decodeURIComponent(location.split('emf_d=')[1] ?? '');
    const html = await site.call(`render?form=contact&draft=${encodeURIComponent(ref)}`);
    const body = (await html.json()) as { data: { html: string; noStore: boolean } };
    expect(body.data.noStore).toBe(true);
    expect(body.data.html).toContain('value="Sam Example"');
    expect(body.data.html).toContain('role="alert"');
  });

  it('drops a forged token without storing anything', async () => {
    const before = site.queries.count;
    const res = await postForm([
      ['_token', 'forged.token'],
      ['_back', '/contact'],
      ['q_name', 'X'],
    ]);
    expect(res.status).toBe(303);
    expect(res.headers.get('location')).toBe('/contact?emf=err');
    expect(site.queries.count - before).toBeLessThan(6);
  });

  it('stores a honeypot hit as spam with no emails', async () => {
    const mails = site.mails.length;
    const token = await site.run((deps) => tokenAged(deps, formId, 10_000));
    const res = await postForm([
      ['_token', token],
      ['_back', '/contact'],
      ['_hp', 'bot text'],
      ['q_name', 'Bot'],
      ['q_email', 'bot@example.test'],
    ]);
    expect(res.headers.get('location')).toBe(`/contact?emf=ok#emf-${formId}`);
    const spam = await site.run((deps) =>
      deps.repo.entries.page({
        formId,
        status: 'spam',
        from: '2000-01-01T00:00:00Z',
        to: '2100-01-01T00:00:00Z',
        limit: 10,
      }),
    );
    expect(spam.items[0]?.doc.spamReason).toBe('honeypot');
    expect(site.mails.length).toBe(mails);
  });

  it('marks a too-fast submit as spam', async () => {
    const token = await site.run((deps) => tokenAged(deps, formId, 100));
    await postForm([
      ['_token', token],
      ['q_name', 'Quick'],
      ['q_email', 'quick@example.test'],
    ]);
    const spam = await site.run((deps) =>
      deps.repo.entries.page({
        formId,
        status: 'spam',
        from: '2000-01-01T00:00:00Z',
        to: '2100-01-01T00:00:00Z',
        limit: 10,
      }),
    );
    expect(spam.items.some((i) => i.doc.spamReason === 'too_fast')).toBe(true);
  });

  it('marks a same-answers resend within 2 minutes as a possible duplicate', async () => {
    const token = await site.run((deps) => tokenAged(deps, formId, 10_000));
    const fields: Array<[string, string]> = [
      ['_token', token],
      ['q_name', 'Twice Example'],
      ['q_email', 'twice@example.test'],
    ];
    await postForm(fields);
    await postForm(fields);
    const page = await site.run((deps) =>
      deps.repo.entries.page({
        formId,
        status: 'new',
        from: '2000-01-01T00:00:00Z',
        to: '2100-01-01T00:00:00Z',
        limit: 10,
      }),
    );
    const twice = page.items.filter((i) => i.doc.answers.q_name === 'Twice Example');
    expect(twice).toHaveLength(2);
    expect(
      twice.some((i) => (i.doc.ext.core as { possibleDuplicateOf?: string } | undefined)?.possibleDuplicateOf),
    ).toBe(true);
  });
});

describe('submit (no JS): logic endings and query hidden fields', () => {
  let logicId: string;

  beforeAll(async () => {
    logicId = await site.run(async (deps) => {
      const definition = contactDefinition();
      definition.fields.push(
        createField('core/hidden', 'q_src', 'Source', { settings: { source: 'query', param: 'src' } }),
      );
      definition.logic = [
        {
          id: 'r_help',
          when: { op: 'eq', left: { field: 'q_topic' }, right: { value: 'help' } },
          // biome-ignore lint/suspicious/noThenProperty: `then` is the logic rule's schema key.
          then: [{ ending: 'e_help' }],
        },
      ];
      definition.endings = [
        { id: 'e_thanks', title: 'Default thanks', body: 'Sent.' },
        { id: 'e_help', title: 'Help is on the way', body: 'We will call.' },
      ];
      const created = await createForm(deps, {
        title: 'Logic',
        slug: 'logic',
        definition,
        settings: contactSettings(),
      });
      if (!created.ok) throw new Error(created.code);
      await publishForm(deps, created.id);
      return created.id;
    });
  });

  it('shows the ending that logic picked after the 303 back', async () => {
    const token = await site.run((deps) => tokenAged(deps, logicId, 10_000));
    const res = await postForm([
      ['_token', token],
      ['_back', '/logic'],
      ['q_name', 'Hana Example'],
      ['q_email', 'hana@example.test'],
      ['q_topic', 'help'],
    ]);
    expect(res.status).toBe(303);
    const back = new URL(res.headers.get('location') ?? '', 'http://site.example.test');
    const query = new URLSearchParams({ form: 'logic', status: 'ok', ending: back.searchParams.get('emf_e') ?? '' });
    const html = ((await (await site.call(`render?${query}`)).json()) as { data: { html: string } }).data.html;
    expect(html).toContain('Help is on the way');
    expect(html).not.toContain('Default thanks');
  });

  it('fills a query hidden field on the server, so a no-JS submit keeps it', async () => {
    const res = await site.call(`render?form=logic&back=${encodeURIComponent('/landing?src=newsletter&x=1')}`);
    const html = ((await res.json()) as { data: { html: string } }).data.html;
    expect(html).toMatch(/name="q_src"[^>]*value="newsletter"|value="newsletter"[^>]*name="q_src"/);
  });
});

describe('submit (no JS): over the parser limits the answers are kept in a draft', () => {
  /** Renders the draft page a 303 points at. */
  async function draftHtml(location: string): Promise<string> {
    const ref = decodeURIComponent(location.split('emf_d=')[1] ?? '');
    const res = await site.call(`render?form=contact&draft=${encodeURIComponent(ref)}`);
    return ((await res.json()) as { data: { html: string } }).data.html;
  }

  it('more than 1,000 parts: 303 to the draft page with the parsed answers and a form error, never home', async () => {
    const token = await site.run((deps) => tokenAged(deps, formId, 10_000));
    const extra = Array.from({ length: 1_010 }, (_v, i): [string, string] => [`q_extra${i}`, 'x']);
    const res = await postForm([
      ['q_name', 'Many Example'],
      ['q_email', 'many@example.test'],
      ...extra,
      ['_token', token],
      ['_back', '/contact'],
    ]);
    expect(res.status).toBe(303);
    const location = res.headers.get('location') ?? '';
    expect(location).toMatch(/^\/f\/contact\?emf_d=/);
    const html = await draftHtml(location);
    expect(html).toContain('value="Many Example"');
    expect(html).toContain('Some answers could not be read');
  });

  it('a file with a bad name: 303 to the draft page with a field error, the other answers kept', async () => {
    const token = await site.run((deps) => tokenAged(deps, formId, 10_000));
    const res = await postForm(
      [
        ['_token', token],
        ['_back', '/contact'],
        ['q_name', 'Slash Example'],
        ['q_email', 'slash@example.test'],
      ],
      [{ name: 'q_cv', filename: '../cv.pdf', type: 'application/pdf', bytes: PDF_BYTES }],
    );
    expect(res.status).toBe(303);
    const html = await draftHtml(res.headers.get('location') ?? '');
    expect(html).toContain('value="Slash Example"');
    expect(html).toContain('Rename the file');
  });
});

describe('submit: entry size cap', () => {
  it('refuses answers over 256 KB with ENTRY_TOO_LARGE and stores nothing (D1 rows fail near 2 MB)', async () => {
    const longId = await site.run(async (deps) => {
      const definition = contactDefinition();
      definition.fields = Array.from({ length: 30 }, (_, i) =>
        createField('core/long_text', `q_${i}`, `Question ${i}`, { settings: { maxLength: 10_000 } }),
      );
      const created = await createForm(deps, { title: 'Long', slug: 'long', definition, settings: contactSettings() });
      if (!created.ok) throw new Error(created.code);
      await publishForm(deps, created.id);
      return created.id;
    });
    const token = await site.run((deps) => tokenAged(deps, longId, 10_000));
    const answers = Object.fromEntries(Array.from({ length: 30 }, (_, i) => [`q_${i}`, 'y'.repeat(9_900)]));
    const res = await postJson({ token, idemKey: 'idem-too-large-0123456789', back: '/long', answers });
    expect(res.status).toBe(422);
    expect(await res.json()).toMatchObject({ ok: false, code: 'ENTRY_TOO_LARGE' });
    const stored = await site.run((deps) =>
      deps.repo.entries.page({
        formId: longId,
        status: 'new',
        from: '2000-01-01T00:00:00Z',
        to: '2100-01-01T00:00:00Z',
        limit: 5,
      }),
    );
    expect(stored.items).toHaveLength(0);
    const small = Object.fromEntries(Array.from({ length: 30 }, (_, i) => [`q_${i}`, 'y'.repeat(1_000)]));
    expect((await postJson({ token, idemKey: 'idem-small-0123456789abc', back: '/long', answers: small })).status).toBe(
      200,
    );
  });
});

describe('submit (JS)', () => {
  it('keeps one entry for retries with the same idemKey and stays inside the query budget', async () => {
    const token = await site.run((deps) => tokenAged(deps, formId, 10_000));
    const body = {
      token,
      idemKey: 'idem-key-0123456789abcdef',
      back: '/contact',
      answers: { q_name: 'Jo', q_email: 'jo@example.test' },
    };
    const before = site.queries.count;
    const first = await postJson(body);
    const spent = site.queries.count - before;
    const second = await postJson(body);
    expect(first.status).toBe(200);
    expect(await second.json()).toMatchObject({ ok: true });
    const page = await site.run((deps) =>
      deps.repo.entries.page({
        formId,
        status: 'new',
        from: '2000-01-01T00:00:00Z',
        to: '2100-01-01T00:00:00Z',
        limit: 100,
      }),
    );
    expect(page.items.filter((i) => i.doc.answers.q_name === 'Jo')).toHaveLength(1);
    // Total SQL incl. EmDash and the after() delivery; plugin queries stay ≤ 16.
    expect(spent).toBeLessThanOrEqual(SUBMIT_BUDGET * 2);
  });

  it('answers 422 with field errors and saves no draft', async () => {
    const token = await site.run((deps) => tokenAged(deps, formId, 10_000));
    const res = await postJson({ token, idemKey: 'idem-key-bad-0123456789', answers: { q_name: '', q_email: 'x' } });
    expect(res.status).toBe(422);
    const json = (await res.json()) as { errors: Array<{ fieldId: string; code: string }> };
    expect(json.errors).toEqual(
      expect.arrayContaining([
        { fieldId: 'q_name', code: 'REQUIRED' },
        { fieldId: 'q_email', code: 'INVALID_EMAIL' },
      ]),
    );
  });

  it('never logs answers, emails or tokens', async () => {
    const spy = vi.spyOn(console, 'log');
    const warn = vi.spyOn(console, 'warn');
    const info = vi.spyOn(console, 'info');
    const token = await site.run((deps) => tokenAged(deps, formId, 10_000));
    await postJson({
      token,
      idemKey: 'idem-key-logs-0123456789',
      answers: { q_name: 'Secret Name', q_email: 'secret@example.test' },
    });
    const all = [...spy.mock.calls, ...warn.mock.calls, ...info.mock.calls, site.logs].flat().map(String).join('\n');
    expect(all).not.toContain('secret@example.test');
    expect(all).not.toContain('Secret Name');
    expect(all).not.toContain(token);
    spy.mockRestore();
    warn.mockRestore();
    info.mockRestore();
  });
});
