/**
 * Import from the Official Forms Plugin (Node, real EmDash runtime)
 *
 * Dry run writes nothing; forms land as drafts; entries come in small idempotent batches with the inbox counters
 * right; admins only; one entries batch stays under the D1 query limit.
 */

/**
 * External Dependencies
 */
import { beforeAll, describe, expect, it } from 'vitest';

/**
 * Internal Dependencies
 */
import type { EntriesResult, FormReport } from '@/import';
import { privateCall } from './admin-call';
import { bootSite, type TestSite } from './harness';
import { officialContactForm, officialOddForm, officialSubmissions } from './official-forms.fixture';

let site: TestSite;

beforeAll(async () => {
  site = await bootSite();
});

/** Imported form result. */
type FormResult = { formId: string; created: boolean; slug: string };

describe('dry run', () => {
  it('reports every form and field and writes nothing', async () => {
    const before = await site.run((deps) => deps.repo.forms.listAll());
    const res = await privateCall<{ forms: FormReport[]; unreadable: number }>(site, 'import/official/dry-run', {
      forms: [officialContactForm(), officialOddForm(), { nope: true }],
    });
    expect(res.status).toBe(200);
    expect(res.data.unreadable).toBe(1);
    const [contact, odd] = res.data.forms;
    expect(contact).toMatchObject({ name: 'Contact us', slug: 'contact', ok: true, importedAs: null, entries: 3 });
    expect(contact?.fields).toHaveLength(13);
    expect(odd).toMatchObject({ slug: 'contact-2', ok: true });
    expect(odd?.fields[0]).toMatchObject({ from: 'signature', to: null });
    expect(await site.run((deps) => deps.repo.forms.listAll())).toHaveLength(before.length);
  });

  it('is for admins only', async () => {
    const res = await privateCall(site, 'import/official/dry-run', { forms: [] }, 'editor');
    expect(res.status).toBe(403);
  });
});

describe('form and entries import', () => {
  let formId = '';

  it('imports the form as a draft once, even when run twice', async () => {
    const first = await privateCall<FormResult>(site, 'import/official/form', {
      form: officialContactForm(),
      withEntries: true,
    });
    expect(first.data).toMatchObject({ created: true, slug: 'contact' });
    formId = first.data.formId;
    const again = await privateCall<FormResult>(site, 'import/official/form', {
      form: officialContactForm(),
      withEntries: true,
    });
    expect(again.data).toMatchObject({ formId, created: false });
    const doc = await site.run((deps) => deps.repo.forms.get(formId));
    expect(doc).toMatchObject({ status: 'draft', publishedRev: 1, title: 'Contact us' });
    const report = await privateCall<{ forms: FormReport[] }>(site, 'import/official/dry-run', {
      forms: [officialContactForm()],
    });
    expect(report.data.forms[0]?.importedAs).toBe(formId);
  });

  it('keeps the draft private: the public render route does not show it', async () => {
    const res = await site.call(`render?form=${formId}`);
    expect(res.status).toBe(404);
  });

  it('imports entries in a batch, skips duplicates and keeps the inbox counts right', async () => {
    const subs = officialSubmissions();
    const before = site.queries.count;
    const res = await privateCall<EntriesResult>(site, 'import/official/entries', {
      sourceFormId: officialContactForm().id,
      submissions: subs,
    });
    const used = site.queries.count - before;
    expect(res.data).toMatchObject({ imported: 3, duplicates: 0, filesLeft: 1, unmapped: 1, notesDropped: 1 });
    expect(used).toBeLessThanOrEqual(15);
    const again = await privateCall<EntriesResult>(site, 'import/official/entries', {
      sourceFormId: officialContactForm().id,
      submissions: subs,
    });
    expect(again.data).toMatchObject({ imported: 0, duplicates: 3 });
    const page = await site.run((deps) =>
      deps.repo.entries.page({
        formId,
        status: 'read',
        from: '2026-10-01T00:00:00Z',
        to: '2026-11-01T00:00:00Z',
        limit: 10,
      }),
    );
    expect(page.items).toHaveLength(2);
    const days = await site.run((deps) => deps.repo.counters.range(formId, ['20261003', '20261004']));
    const sum = (k: string) => days.reduce((n, d) => n + (Number((d as Record<string, unknown>)[k]) || 0), 0);
    expect([sum('e_new'), sum('e_read'), sum('completes')]).toEqual([1, 2, 3]);
  });

  it('stays under the D1 limit in the worst case: 10 entries on 10 new days (measured 31 queries)', async () => {
    const base = officialSubmissions()[0];
    const subs = Array.from({ length: 10 }, (_, i) => ({
      ...base,
      id: `01JOFFICIALSUB1000000000${String(i).padStart(2, '0')}`,
      createdAt: `2026-09-${String(i + 1).padStart(2, '0')}T08:00:00.000Z`,
    }));
    const before = site.queries.count;
    const res = await privateCall<EntriesResult>(site, 'import/official/entries', {
      sourceFormId: officialContactForm().id,
      submissions: subs,
    });
    const used = site.queries.count - before;
    expect(res.data.imported).toBe(10);
    expect(used).toBeLessThanOrEqual(35);
  });

  it('asks for the form first when it was never imported', async () => {
    const res = await privateCall(site, 'import/official/entries', { sourceFormId: 'unknown', submissions: [] });
    expect(res).toMatchObject({ status: 409, error: { code: 'IMPORT_FORM_FIRST' } });
  });

  it('refuses an unreadable form with a clear code', async () => {
    const res = await privateCall(site, 'import/official/form', { form: { id: 'x' } });
    expect(res).toMatchObject({ status: 400, error: { code: 'IMPORT_UNREADABLE' } });
  });
});
