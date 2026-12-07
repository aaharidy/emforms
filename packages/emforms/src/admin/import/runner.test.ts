/**
 * Import Runner Tests (Node + workerd): batches of 10, paging, progress, a failed form does not stop the rest
 */

/**
 * External Dependencies
 */
import { describe, expect, it } from 'vitest';

/**
 * Internal Dependencies
 */
import { type ImportApi, ImportApiError, type SourcePage } from './api';
import { type RunProgress, runImport } from './runner';

/** A fake API: `pages` per form id, records the batch sizes. */
function fakeApi(pages: Record<string, SourcePage[]>, failForm?: string) {
  const batches: number[] = [];
  const reads: Array<string | null> = [];
  const api: ImportApi = {
    officialForms: async () => ({ items: [] }),
    dryRun: async () => ({ forms: [], unreadable: 0 }),
    officialSubmissions: async (formId, cursor) => {
      reads.push(cursor);
      const list = pages[formId] ?? [];
      const at = cursor ? Number(cursor) : 0;
      return list[at] ?? { items: [] };
    },
    importForm: async (form) => {
      const id = (form as { id: string }).id;
      if (id === failForm) throw new ImportApiError('IMPORT_INVALID', 'bad', 422);
      return { formId: `frm_${id}`, created: true, slug: id };
    },
    importEntries: async (_id, subs) => {
      batches.push(subs.length);
      return { imported: subs.length - 1, duplicates: 1, filesLeft: 0, unmapped: 0, notesDropped: 0 };
    },
  };
  return { api, batches, reads };
}

/** Builds n fake submissions. */
const subs = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `s${i}` }));

describe('runImport', () => {
  it('pages through submissions and posts them 10 at a time', async () => {
    const { api, batches, reads } = fakeApi({
      a: [
        { items: subs(25), cursor: '1', hasMore: true },
        { items: subs(7), cursor: null, hasMore: false },
      ],
    });
    const seen: RunProgress[] = [];
    const out = await runImport(api, [{ sourceId: 'a', name: 'A', form: { id: 'a' }, entries: 32 }], true, (p) =>
      seen.push(p),
    );
    expect(batches).toEqual([10, 10, 5, 7]);
    expect(reads).toEqual([null, '1']);
    expect(out[0]).toMatchObject({ ok: true, formId: 'frm_a', imported: 28, duplicates: 4 });
    expect(seen.at(-1)).toMatchObject({ done: 32, total: 32 });
  });

  it('skips entries when not asked and keeps going after a failed form', async () => {
    const { api, batches } = fakeApi({ b: [{ items: subs(3) }] }, 'a');
    const out = await runImport(
      api,
      [
        { sourceId: 'a', name: 'A', form: { id: 'a' }, entries: 1 },
        { sourceId: 'b', name: 'B', form: { id: 'b' }, entries: 3 },
      ],
      false,
      () => {},
    );
    expect(out).toEqual([
      { ok: false, sourceId: 'a', name: 'A', code: 'IMPORT_INVALID' },
      { ok: true, sourceId: 'b', name: 'B', formId: 'frm_b', created: true, imported: 0, duplicates: 0, filesLeft: 0 },
    ]);
    expect(batches).toEqual([]);
  });

  it('stops when the source repeats a cursor', async () => {
    const { api, reads } = fakeApi({ c: [{ items: subs(1), cursor: '0', hasMore: true }] });
    await runImport(api, [{ sourceId: 'c', name: 'C', form: { id: 'c' }, entries: 1 }], true, () => {});
    expect(reads.length).toBeLessThanOrEqual(2);
  });
});
