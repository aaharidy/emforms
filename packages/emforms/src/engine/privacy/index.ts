/**
 * Privacy Helpers (GDPR export / erase)
 *
 * Finds a person's entries by `subjectHash` (HMAC of the lower-cased email). No index on it in v1, so the admin walks
 * bounded `createdAt` windows page by page (browser-driven loop); each call reads ≤ 4 pages.
 */

/**
 * Internal Dependencies
 */
import type { EntryDoc, EntryStatus } from '@emforms/schema';
import type { EngineDeps } from '@/engine/deps';
import { deleteEntries } from '@/engine/entries';
import { answerLines } from '@/engine/outbox';
import type { CreatedWindow } from '@/engine/ports';
import { subjectHashOf } from '@/engine/submit/entry';

/** Statuses searched. */
const STATUSES: EntryStatus[] = ['new', 'read', 'spam', 'trash'];

/** One search step. */
export interface SubjectSearch extends CreatedWindow {
  /** Form to search. */
  formId: string;
  /** The person's email. */
  email: string;
}

/** Matches of one window. */
export interface SubjectMatches {
  /** Matching entries. */
  items: Array<{ id: string; doc: EntryDoc }>;
  /** True when a status page was full (narrow the window and search again). */
  truncated: boolean;
}

/** Finds the person's entries in one window. DB: ≤ 4 (one page per status). */
export async function findSubjectEntries(deps: EngineDeps, q: SubjectSearch): Promise<SubjectMatches> {
  const hash = await subjectHashOf(deps, q.email);
  const out: SubjectMatches = { items: [], truncated: false };
  for (const status of STATUSES) {
    const page = await deps.repo.entries.page({ formId: q.formId, status, from: q.from, to: q.to, limit: 100 });
    if (page.hasMore) out.truncated = true;
    for (const item of page.items) if (item.doc.subjectHash === hash) out.items.push(item);
  }
  return out;
}

/** Export rows of the matches (labels + plain answers, no internal ids beyond the entry id). DB: 1 per revision. */
export async function exportSubject(
  deps: EngineDeps,
  matches: SubjectMatches,
): Promise<Array<{ entryId: string; createdAt: string; answers: Array<[string, string]> }>> {
  const rows = [];
  for (const { id, doc } of matches.items) {
    const revision = await deps.repo.revisions.get(doc.formId, doc.formRev);
    rows.push({
      entryId: id,
      createdAt: doc.createdAt,
      answers: revision ? answerLines(revision.definition, doc.answers, doc.files) : [],
    });
  }
  return rows;
}

/** Erases the matches (files, outbox docs and add-on data included). */
export async function eraseSubject(deps: EngineDeps, matches: SubjectMatches): Promise<number> {
  return deleteEntries(
    deps,
    matches.items.map((i) => i.id),
    'delete',
  );
}
