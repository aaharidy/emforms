/**
 * Forms: Read Use Cases
 */

/**
 * Internal Dependencies
 */
import { sumCounters } from '@/engine/counters';
import { NotFoundError } from '@/routes/admin/shared/errors';
import type { AdminRepository } from '@/routes/admin/shared/repo-types';
import { addDays, dayKeys } from '@/routes/admin/shared/time';
import type { FormDetail, FormRow, FormStats, VersionRow } from '@/routes/admin/types';
import { questionCount } from './defaults';

/** Lists every form, newest change first. DB: 1 per 100 forms. */
export async function listForms(repo: AdminRepository): Promise<FormRow[]> {
  const all = await repo.forms.listAll();
  return all
    .map(({ id, doc }) => ({
      id,
      title: doc.title,
      slug: doc.slug,
      status: doc.status,
      mode: doc.draft.display.mode,
      questions: questionCount(doc.draft),
      publishedRev: doc.publishedRev,
      createdAt: doc.createdAt,
      updatedAt: doc.updatedAt,
    }))
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

/** One choice of the editor's Form block picker. */
export interface FormOption {
  /** Form id (stored on the block). */
  id: string;
  /** Title, with a note when visitors cannot see the form yet. */
  name: string;
}

/** Picker choices for the Form block: published forms first, then the rest by title. DB: 1 per 100 forms. */
export async function formOptions(repo: AdminRepository): Promise<{ items: FormOption[] }> {
  const all = await repo.forms.listAll();
  const items = all
    .map(({ id, doc }) => ({ id, title: doc.title, live: doc.status === 'published' }))
    .sort((a, b) => Number(b.live) - Number(a.live) || a.title.localeCompare(b.title))
    .map(({ id, title, live }) => ({ id, name: live ? title : `${title} (not published)` }));
  return { items };
}

/** Lifetime tab counts and 30-day counters for up to 10 forms (daily counters, never `count()`). DB: 1 + about 1 per form-year. */
export async function formStats(repo: AdminRepository, ids: string[], now: Date): Promise<FormStats[]> {
  const created = new Map((await repo.forms.listAll()).map((f) => [f.id, f.doc.createdAt]));
  const recent = new Set(dayKeys(addDays(now, -29), now));
  return Promise.all(
    ids.map(async (id) => {
      const start = new Date(created.get(id) ?? addDays(now, -29).toISOString());
      const docs = await repo.counters.range(id, dayKeys(start, now, 3700));
      const all = sumCounters(docs);
      const last30 = sumCounters(docs.filter((d) => recent.has(d.day)));
      return {
        id,
        entries: all.tabs.new + all.tabs.read,
        unread: all.tabs.new,
        views: last30.views,
        starts: last30.starts,
        completes: last30.completes,
        spam: last30.tabs.spam,
      };
    }),
  );
}

/** True when two definitions differ. */
export function definitionsDiffer(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) !== JSON.stringify(b);
}

/** Reads one form for the builder. DB: 2-3. */
export async function getForm(repo: AdminRepository, id: string): Promise<FormDetail> {
  const v = await repo.forms.getVersioned(id);
  if (!v) throw new NotFoundError('This form no longer exists.');
  const published = v.doc.publishedRev ? await repo.revisions.get(id, v.doc.publishedRev) : null;
  const unpublishedChanges = published ? definitionsDiffer(published.definition, v.doc.draft) : false;
  return { id, doc: v.doc, revision: v.revision, unpublishedChanges };
}

/** Lists the last 20 published versions. DB: 2. */
export async function listVersions(repo: AdminRepository, id: string): Promise<VersionRow[]> {
  const doc = await repo.forms.get(id);
  if (!doc) throw new NotFoundError('This form no longer exists.');
  const last = doc.publishedRev ?? 0;
  const revs = Array.from({ length: Math.min(last, 20) }, (_, i) => last - i);
  const list = await repo.revisions.getMany(id, revs);
  return list.map((r) => ({ rev: r.rev, createdAt: r.createdAt, questions: questionCount(r.definition) }));
}
