/**
 * Import Runner
 *
 * The browser-driven loop: one form at a time, then its entries in batches of 10 (each call stays under D1's query
 * limit). A failed form is reported and the next one still runs. Pure: the API is passed in, so tests need no DOM.
 */

/**
 * Internal Dependencies
 */
import { codeOf, type ImportApi } from './api';

/** Submissions per import call (matches the server's `ENTRY_BATCH`). */
export const ENTRY_BATCH = 10;

/** Safety stop for a source that keeps returning the same cursor. */
const MAX_PAGES = 2000;

/** One form to import. */
export interface RunItem {
  /** Official form id. */
  sourceId: string;
  /** Name for progress text. */
  name: string;
  /** The raw official form. */
  form: unknown;
  /** Submissions the official plugin counted. */
  entries: number;
}

/** Progress of the running form. */
export interface RunProgress {
  /** Index of the form being imported. */
  index: number;
  /** Its name. */
  name: string;
  /** Entries done so far. */
  done: number;
  /** Entries expected. */
  total: number;
}

/** Outcome of one form. */
export type RunResult =
  | {
      ok: true;
      sourceId: string;
      name: string;
      formId: string;
      created: boolean;
      imported: number;
      duplicates: number;
      filesLeft: number;
    }
  | { ok: false; sourceId: string; name: string; code: string };

/** Imports the entries of one form; returns the totals. */
async function runEntries(
  api: ImportApi,
  item: RunItem,
  onEntries: (done: number) => void,
): Promise<{ imported: number; duplicates: number; filesLeft: number }> {
  const sum = { imported: 0, duplicates: 0, filesLeft: 0 };
  let cursor: string | null = null;
  const seen = new Set<string>();
  for (let page = 0; page < MAX_PAGES; page++) {
    const res = await api.officialSubmissions(item.sourceId, cursor);
    for (let i = 0; i < res.items.length; i += ENTRY_BATCH) {
      const r = await api.importEntries(item.sourceId, res.items.slice(i, i + ENTRY_BATCH));
      sum.imported += r.imported;
      sum.duplicates += r.duplicates;
      sum.filesLeft += r.filesLeft;
      onEntries(sum.imported + sum.duplicates);
    }
    const next = res.hasMore && res.cursor ? res.cursor : null;
    if (!next || seen.has(next)) break;
    seen.add(next);
    cursor = next;
  }
  return sum;
}

/** Runs the import for every item, in order. */
export async function runImport(
  api: ImportApi,
  items: RunItem[],
  withEntries: boolean,
  onProgress: (p: RunProgress) => void,
): Promise<RunResult[]> {
  const out: RunResult[] = [];
  for (const [index, item] of items.entries()) {
    const total = withEntries ? item.entries : 0;
    onProgress({ index, name: item.name, done: 0, total });
    try {
      const form = await api.importForm(item.form, withEntries);
      const counts = withEntries
        ? await runEntries(api, item, (done) =>
            onProgress({ index, name: item.name, done, total: Math.max(total, done) }),
          )
        : { imported: 0, duplicates: 0, filesLeft: 0 };
      out.push({
        ok: true,
        sourceId: item.sourceId,
        name: item.name,
        formId: form.formId,
        created: form.created,
        ...counts,
      });
    } catch (error) {
      out.push({ ok: false, sourceId: item.sourceId, name: item.name, code: codeOf(error) });
    }
  }
  return out;
}
