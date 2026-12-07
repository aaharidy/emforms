/**
 * Entries: Read Use Cases
 */

/**
 * Internal Dependencies
 */
import type { AnswerValue, Answers, EntryDoc, EntryStatus } from '@emforms/schema';
import { NotFoundError } from '@/routes/admin/shared/errors';
import type { AdminRepository } from '@/routes/admin/shared/repo-types';
import type { EntryCounts, EntryDetail, EntryListResponse, EntryRow, ExportPage } from '@/routes/admin/types';
import { sumCounters } from '@/engine/counters';
import { DAY_MS, dayKeys } from '@/routes/admin/shared/time';
import type { EngineDeps } from '@/engine/deps';
import { changeStatus } from '@/engine/entries';
import type { Folder } from '../inputs';
import { readWindowed } from './window';

/** Statuses per folder. */
export const FOLDER_STATUSES: Record<Folder, EntryStatus[]> = {
  inbox: ['new', 'read'],
  spam: ['spam'],
  trash: ['trash'],
};

/** Window for the "possible duplicate" badge. */
const DUPLICATE_WINDOW_MS = 2 * 60 * 1000;

/** Max characters of a text answer in the list. */
const CELL_CHARS = 200;

/** Page query input. */
export interface PageInput {
  /** Form id. */
  formId: string;
  /** Folder. */
  folder: Folder;
  /** From (ISO). */
  from?: string | undefined;
  /** To (ISO). */
  to?: string | undefined;
  /** Cursor. */
  cursor?: string | undefined;
  /** Page size. */
  limit: number;
}

/** True when the value is a list of stored files. */
function isFiles(v: AnswerValue): boolean {
  return Array.isArray(v) && v.some((x) => typeof x === 'object' && x !== null);
}

/** Cuts long text and leaves file answers out. */
export function trimAnswers(answers: Answers): Answers {
  const out: Answers = {};
  for (const [k, v] of Object.entries(answers)) {
    if (isFiles(v)) continue;
    out[k] = typeof v === 'string' && v.length > CELL_CHARS ? `${v.slice(0, CELL_CHARS)}…` : v;
  }
  return out;
}

/** Marks rows whose answers equal the next older row stored within 2 minutes. */
export function markDuplicates(items: Array<{ id: string; doc: EntryDoc }>): Set<string> {
  const out = new Set<string>();
  for (let i = 0; i < items.length - 1; i += 1) {
    const a = items[i];
    const b = items[i + 1];
    if (!a || !b) continue;
    const gap = Date.parse(a.doc.createdAt) - Date.parse(b.doc.createdAt);
    if (gap <= DUPLICATE_WINDOW_MS && JSON.stringify(a.doc.answers) === JSON.stringify(b.doc.answers)) out.add(a.id);
  }
  return out;
}

/** The earlier of two ISO timestamps. */
function earliest(a: string, b: string): string {
  return [a, b].sort()[0] ?? a;
}

/** Clock slack for entries stored right now. */
const SLACK_MS = 5 * 60 * 1000;

/** Resolves the window bounds of a page (cursor = previous lower edge). DB: 0-1. */
async function bounds(repo: AdminRepository, input: PageInput, now: Date): Promise<{ lower: string; upper: string }> {
  let lower = input.from;
  if (!lower) {
    const form = await repo.forms.get(input.formId);
    if (!form) throw new NotFoundError('This form no longer exists.');
    lower = new Date(Date.parse(form.createdAt) - SLACK_MS).toISOString();
  }
  // Never start a window in the future: the widening steps would be spent on empty time.
  const ceiling = new Date(now.getTime() + SLACK_MS).toISOString();
  const wanted = input.cursor ?? input.to ?? ceiling;
  return { lower, upper: earliest(wanted, ceiling) };
}

/** One windowed page of a folder plus the window bounds it was read in (inbox sources read the same range). */
export async function readBoundedPage(repo: AdminRepository, input: PageInput, now: Date) {
  const { lower, upper } = await bounds(repo, input, now);
  const page = await readWindowed(repo, {
    formId: input.formId,
    statuses: FOLDER_STATUSES[input.folder],
    lower,
    upper,
    limit: input.limit,
  });
  return { page, lower, upper };
}

/** One windowed page of a folder. */
async function readPage(repo: AdminRepository, input: PageInput, now: Date) {
  return (await readBoundedPage(repo, input, now)).page;
}

/** One inbox page. DB: 1-7. */
export async function listEntries(repo: AdminRepository, input: PageInput, now: Date): Promise<EntryListResponse> {
  const page = await readPage(repo, input, now);
  return { items: toEntryRows(page.items), cursor: page.cursor, hasMore: page.hasMore };
}

/** Inbox rows of a page of entries (duplicates marked, long text cut). */
export function toEntryRows(entries: Array<{ id: string; doc: EntryDoc }>): EntryRow[] {
  const dupes = markDuplicates(entries);
  return entries.map(({ id, doc }) => ({
    id,
    status: doc.status,
    starred: doc.starred,
    createdAt: doc.createdAt,
    spamReason: doc.spamReason,
    possibleDuplicate:
      dupes.has(id) || Boolean((doc.ext.core as { possibleDuplicateOf?: string } | undefined)?.possibleDuplicateOf),
    answers: trimAnswers(doc.answers),
    fileCount: doc.files.length,
    ext: doc.ext,
  }));
}

/** One export page with full answers. DB: 1-7. */
export async function exportPage(repo: AdminRepository, input: PageInput, now: Date): Promise<ExportPage> {
  const page = await readPage(repo, input, now);
  return { rows: page.items, cursor: page.cursor, hasMore: page.hasMore };
}

/** Folder counts from the engine's daily tab counters (never `count()`), clamped to the form's life. DB: 1 + 1 per 100 days. */
export async function entryCounts(
  repo: AdminRepository,
  input: { formId: string; from: string; to: string },
  now: Date,
): Promise<EntryCounts> {
  const form = await repo.forms.get(input.formId);
  if (!form) throw new NotFoundError('This form no longer exists.');
  const from = [input.from, form.createdAt].sort()[1] ?? input.from;
  const end = new Date(now.getTime() + DAY_MS).toISOString();
  const to = earliest(input.to, end);
  const { tabs } = sumCounters(await repo.counters.range(input.formId, dayKeys(new Date(from), new Date(to), 3700)));
  return { inbox: tabs.new + tabs.read, unread: tabs.new, spam: tabs.spam, trash: tabs.trash };
}

/** One entry with the questions it answered and its deliveries; opening marks it read through the engine. DB: 4-6. */
export async function getEntry(
  repo: AdminRepository,
  deps: EngineDeps,
  id: string,
  markRead: boolean,
): Promise<EntryDetail> {
  const entry = await repo.entries.get(id);
  if (!entry) throw new NotFoundError('This entry no longer exists.');
  const [revision, job, form] = await Promise.all([
    repo.revisions.get(entry.formId, entry.formRev),
    repo.outbox.get(id),
    repo.forms.get(entry.formId),
  ]);
  const definition = revision?.definition ?? form?.draft;
  if (!definition) throw new NotFoundError('The form of this entry no longer exists.');
  if (markRead && entry.status === 'new') {
    if ((await changeStatus(deps, id, 'read')).ok) entry.status = 'read';
  }
  const uses = new Map((form?.settings.integrations ?? []).map((u) => [u.id, u]));
  const deliveries = (job?.targets ?? []).map((t) => ({
    ...t,
    integration: t.kind === 'email' ? null : (uses.get(t.id)?.integration ?? null),
    connectionId: t.kind === 'email' ? null : (uses.get(t.id)?.connectionId ?? null),
  }));
  return { id, entry, definition, deliveries };
}
