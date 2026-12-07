/**
 * Security Review Regression Tests (Node, real EmDash runtime on SQLite)
 *
 * One test per defect found in the wave 3 security review.
 */

/**
 * External Dependencies
 */
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';

/**
 * Internal Dependencies
 */
import type { EntryDoc } from '@emforms/schema';
import { publishForm, saveFormDraft } from '@/engine/forms';
import { resetLimiter } from '@/engine/limits/memory';
import { subjectHashOf } from '@/engine/submit/entry';
import { resetSettingsCache } from '@/plugin/settings';
import { issueToken } from '@/security';
import { privateCall } from './admin-call';
import { bootSite, type TestSite } from './harness';
import { contactDefinition, contactSettings, multipart, PDF_BYTES, seedContact, tokenAged } from './fixtures';

/** Every entry of a form, any status, any date. */
const ANY_TIME = { from: '1970-01-01T00:00:00.000Z', to: '2999-01-01T00:00:00.000Z' };

let site: TestSite;

beforeAll(async () => {
  site = await bootSite({ files: { driver: 'local', dir: mkdtempSync(join(tmpdir(), 'emforms-sec-')) } });
});

afterEach(() => resetLimiter());

/** All entries of a form (every status). */
async function entriesOf(formId: string): Promise<Array<{ id: string; doc: EntryDoc }>> {
  return site.run(async (deps) => {
    const out: Array<{ id: string; doc: EntryDoc }> = [];
    for (const status of ['new', 'read', 'spam', 'trash'] as const) {
      out.push(...(await deps.repo.entries.page({ formId, status, ...ANY_TIME, limit: 100 })).items);
    }
    return out;
  });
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

describe('answers and spam checks always use the live revision', () => {
  /** A contact form at revision 2: rev 2 turns the honeypot on and makes the message required. */
  async function twoRevisions(slug: string): Promise<string> {
    const settings = contactSettings();
    settings.spam = { turnstile: false, honeypot: false, minFillMs: 0 };
    const formId = await site.run((deps) => seedContact(deps, slug, settings));
    await site.run(async (deps) => {
      const s = contactSettings();
      s.spam = { turnstile: false, honeypot: true, minFillMs: 0 };
      const draft = contactDefinition();
      draft.fields = draft.fields.map((f) => (f.id === 'q_msg' ? { ...f, required: true } : f));
      await saveFormDraft(deps, formId, { draft, settings: s });
      return publishForm(deps, formId);
    });
    return formId;
  }

  it('refuses a JS submit with an older revision token (FORM_CHANGED) and stores nothing', async () => {
    const formId = await twoRevisions('rev-js');
    // The attacker asks the public token route for revision 1 (no DB check), fills the honeypot, skips q_msg.
    const token = await site.run((deps) => tokenAged(deps, formId, 10_000, 1));
    const res = await postJson({
      token,
      idemKey: 'sec-test-honeypot-0001',
      hp: 'bot text',
      answers: { q_name: 'Bot', q_email: 'bot@example.test' },
      back: '/',
    });
    expect(res.status).toBe(409);
    expect(await res.json()).toMatchObject({ ok: false, code: 'FORM_CHANGED' });
    expect(await entriesOf(formId)).toHaveLength(0);
  });

  it('sends a no-JS submit with an older token to the draft page, values kept, with a note', async () => {
    const formId = await twoRevisions('rev-nojs');
    const token = await site.run((deps) => tokenAged(deps, formId, 10_000, 1));
    const { body, contentType } = multipart([
      ['_token', token],
      ['_back', '/contact'],
      ['q_name', 'Sam Example'],
      ['q_email', 'sam@example.test'],
    ]);
    const res = await site.call('submit', {
      method: 'POST',
      headers: { 'content-type': contentType },
      body,
      settle: true,
    });
    expect(res.status).toBe(303);
    const location = res.headers.get('location') ?? '';
    expect(location).toMatch(/^\/f\/rev-nojs\?emf_d=/);
    const ref = decodeURIComponent(location.split('emf_d=')[1] ?? '');
    const page = (await (await site.call(`render?form=rev-nojs&draft=${encodeURIComponent(ref)}`)).json()) as {
      data: { html: string };
    };
    expect(page.data.html).toContain('value="Sam Example"');
    expect(page.data.html).toContain('This form was updated');
    expect(await entriesOf(formId)).toHaveLength(0);
  });

  it('accepts the same answers with a token for the live revision (checked against it)', async () => {
    const formId = await twoRevisions('rev-live');
    const token = await site.run((deps) => tokenAged(deps, formId, 10_000, 2));
    const missing = await postJson({
      token,
      idemKey: 'sec-test-live-00000001',
      answers: { q_name: 'Sam', q_email: 'sam@example.test' },
      back: '/',
    });
    expect(missing.status).toBe(422);
    const ok = await postJson({
      token,
      idemKey: 'sec-test-live-00000002',
      answers: { q_name: 'Sam', q_email: 'sam@example.test', q_msg: 'Hello' },
      back: '/',
    });
    expect(ok.status).toBe(200);
    expect(await entriesOf(formId)).toHaveLength(1);
  });
});

describe('events', () => {
  it('writes no counter row for a form that does not exist', async () => {
    const fake = 'frm_01NOSUCHFORM0000000000000A';
    const token = await site.run((deps) => issueToken(deps.keys, fake, 1, Date.now()));
    const res = await site.call('events', {
      method: 'POST',
      headers: { 'content-type': 'text/plain' },
      body: JSON.stringify({ token, events: [{ name: 'view', formId: fake }] }),
    });
    expect(res.status).toBe(200);
    expect(((await res.json()) as { data: { counted: number } }).data.counted).toBe(0);
    const rows = await site.run(async (deps) =>
      deps.repo.counters.range(fake, [new Date().toISOString().slice(0, 10).replace(/-/g, '')]),
    );
    expect(rows).toHaveLength(0);
  });
});

describe('daily upload byte cap', () => {
  it('counts no-JS inline files too, so the cap holds on every path', async () => {
    const formId = await site.run((deps) => seedContact(deps, 'cap-inline'));
    await site.run(async (_deps, ctx) => {
      await ctx.settings.set('uploadMiBPerDay', 1);
      resetSettingsCache();
      return null;
    });
    const big = new Uint8Array(700_000);
    big.set(PDF_BYTES);
    const statuses: string[] = [];
    for (const name of ['Sam One', 'Sam Two']) {
      const token = await site.run((deps) => tokenAged(deps, formId, 10_000));
      const { body, contentType } = multipart(
        [
          ['_token', token],
          ['_back', '/contact'],
          ['q_name', name],
          ['q_email', 'sam@example.test'],
        ],
        [{ name: 'q_cv', filename: 'cv.pdf', type: 'application/pdf', bytes: big }],
      );
      const res = await site.call('submit', {
        method: 'POST',
        headers: { 'content-type': contentType },
        body,
        settle: true,
      });
      statuses.push(res.headers.get('location') ?? '');
    }
    await site.run(async (_deps, ctx) => {
      await ctx.settings.delete('uploadMiBPerDay');
      resetSettingsCache();
      return null;
    });
    const withFiles = (await entriesOf(formId)).filter((e) => e.doc.files.length > 0);
    expect(withFiles).toHaveLength(1);
    expect(statuses[1]).toMatch(/^\/f\/cap-inline\?emf_d=/);
  });
});

describe('imported entries older than the imported form', () => {
  /** Imports one official form with one 2025 entry; returns our form id. */
  async function importOld(sourceId: string, slug: string): Promise<string> {
    const form = {
      id: sourceId,
      name: 'Old contact',
      slug,
      pages: [
        {
          fields: [
            { type: 'text', name: 'name', label: 'Name' },
            { type: 'email', name: 'email', label: 'Email' },
          ],
        },
      ],
      settings: { retentionDays: 30 },
    };
    const imported = await privateCall<{ formId: string }>(site, 'import/official/form', { form, withEntries: true });
    expect(imported.status).toBe(200);
    const sub = {
      id: `${sourceId}-1`,
      formId: sourceId,
      data: { name: 'Jane Doe', email: 'Jane@Example.test' },
      createdAt: '2025-03-01T10:00:00.000Z',
    };
    const entries = await privateCall(site, 'import/official/entries', { sourceFormId: sourceId, submissions: [sub] });
    expect(entries.status).toBe(200);
    return imported.data.formId;
  }

  it('are deleted with the form', async () => {
    const formId = await importOld('off_del', 'old-del');
    expect(await entriesOf(formId)).toHaveLength(1);
    for (let i = 0; i < 5; i++) {
      const step = await privateCall<{ done: boolean }>(site, 'forms/delete', { id: formId });
      expect(step.status).toBe(200);
      if (step.data.done) break;
    }
    expect(await entriesOf(formId)).toHaveLength(0);
  });

  it('are deleted by retention once expired (within a few nightly runs: 12 pages per run)', async () => {
    const formId = await importOld('off_ret', 'old-ret');
    for (let night = 0; night < 3; night++) await site.cron('retention');
    expect(await entriesOf(formId)).toHaveLength(0);
  });

  it('carry the subject hash, so "find my data" finds them', async () => {
    const formId = await importOld('off_subj', 'old-subj');
    const [entry] = await entriesOf(formId);
    const want = await site.run((deps) => subjectHashOf(deps, 'jane@example.test'));
    expect(entry?.doc.subjectHash).toBe(want);
  });
});
