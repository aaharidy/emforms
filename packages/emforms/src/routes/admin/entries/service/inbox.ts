/**
 * Inbox With Add-on Sources
 *
 * Reads the entries page as before, then asks each inbox source for the same time range the page covered and
 * merges newest first. A source page that was cut (`hasMore`) moves the page floor up to its oldest row, so nothing
 * between is skipped; rows below the floor come on the next page. A page never splits rows of the same time.
 * Without sources this is exactly `listEntries`. Counts and CSV export stay entry-only.
 */

/**
 * Internal Dependencies
 */
import type { AddonDefinition, InboxSourceRow } from '@emforms/sdk';
import { type ActiveInboxSource, getInboxSourceRow, inboxSourceOf, inboxSourcesFor, type RouteCtx } from '@/registry';
import { readInboxSource } from '@/registry';
import { NotFoundError } from '@/routes/admin/shared/errors';
import type { AdminRepository } from '@/routes/admin/shared/repo-types';
import type { EntryListResponse, EntryRow, SourceEntryDetail } from '@/routes/admin/types';
import { listEntries, type PageInput, readBoundedPage, toEntryRows, trimAnswers } from './read';

/** Normal ISO form of a time (cursors compare as strings). */
function isoOf(at: string): string {
  const ms = Date.parse(at);
  return Number.isNaN(ms) ? at : new Date(ms).toISOString();
}

/** Newest first; same time by id. */
function newestFirst(a: EntryRow, b: EntryRow): number {
  return b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id);
}

/** An inbox row for one source row. */
function sourceRow(source: ActiveInboxSource, row: InboxSourceRow): EntryRow {
  return {
    id: row.id,
    status: 'read',
    starred: false,
    createdAt: isoOf(row.at),
    spamReason: null,
    possibleDuplicate: false,
    answers: trimAnswers(row.answers ?? {}),
    fileCount: 0,
    ext: { [source.addon.id]: row.ext ?? {} },
    source: { id: source.id, label: source.def.label },
  };
}

/** Cuts a merged list after `limit` rows without splitting rows of the same time. */
function cut(rows: EntryRow[], limit: number): EntryRow[] {
  let end = limit;
  while (end < rows.length && rows[end]?.createdAt === rows[limit - 1]?.createdAt) end += 1;
  return rows.slice(0, end);
}

/** One inbox page with source rows merged in. DB: 1-7 + per source 0–1 (gate) + 1. */
export async function listInbox(
  repo: AdminRepository,
  input: PageInput,
  now: Date,
  ctx: RouteCtx,
  addons: readonly AddonDefinition[],
): Promise<EntryListResponse> {
  const sources = inboxSourcesFor(addons, input.folder);
  if (sources.length === 0) return listEntries(repo, input, now);
  const { page, lower, upper } = await readBoundedPage(repo, input, now);
  const rangeLow = page.hasMore && page.cursor ? page.cursor : lower;
  const query = { formId: input.formId, from: rangeLow, to: upper, limit: input.limit };
  const pages = await Promise.all(sources.map((s) => readInboxSource(ctx, s, query)));
  let floor = rangeLow;
  for (const p of pages) {
    const last = p.items[p.items.length - 1];
    if (p.hasMore && last && isoOf(last.at) > floor) floor = isoOf(last.at);
  }
  const fromSources = pages.flatMap((p, i) => {
    const source = sources[i];
    return source ? p.items.map((r) => sourceRow(source, r)) : [];
  });
  const merged = [...toEntryRows(page.items), ...fromSources].filter((r) => r.createdAt >= floor).sort(newestFirst);
  if (merged.length > input.limit) {
    const items = cut(merged, input.limit);
    return { items, cursor: items[items.length - 1]?.createdAt ?? null, hasMore: true };
  }
  if (floor > rangeLow) return { items: merged, cursor: floor, hasMore: true };
  return { items: merged, cursor: page.cursor, hasMore: page.hasMore };
}

/** One source row for the drawer. DB: 0–1 (gate) + the source read + 1–2 (revision or draft). */
export async function getSourceEntry(
  repo: AdminRepository,
  id: string,
  ctx: RouteCtx,
  addons: readonly AddonDefinition[],
): Promise<SourceEntryDetail> {
  const source = inboxSourceOf(addons, id);
  const row = source ? await getInboxSourceRow(ctx, source, id) : null;
  if (!source || !row) throw new NotFoundError('This entry no longer exists.');
  const revision = await repo.revisions.get(row.formId, row.formRev);
  const definition = revision?.definition ?? (await repo.forms.get(row.formId))?.draft;
  if (!definition) throw new NotFoundError('The form of this entry no longer exists.');
  return {
    id,
    source: { id: source.id, label: source.def.label },
    formId: row.formId,
    createdAt: isoOf(row.at),
    answers: row.answers ?? {},
    definition,
  };
}
