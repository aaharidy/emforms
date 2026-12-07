/**
 * Entry Actions (used by the admin lane's inbox routes, retention and privacy)
 *
 * Status changes keep the tab counters right; delete removes files, the outbox doc and (via `entry.beforeDelete`)
 * add-on data. "Not spam" restores counts and can send the notifications then.
 */

/**
 * Internal Dependencies
 */
import { DOC_ID_PREFIX, type EntryDoc, type EntryStatus, MAX_PAGE_SIZE } from '@emforms/schema';
import { statusKey } from '@/engine/counters';
import type { EngineDeps } from '@/engine/deps';
import { deleteEntryFiles } from '@/engine/files';
import { buildTargets, deliverAfter, enqueue } from '@/engine/outbox';
import { DAY_MS, dayKey, iso } from '@/engine/time';

/** Result of a status change. */
export type StatusChange =
  | { ok: true; from: EntryStatus; to: EntryStatus }
  | { ok: false; code: 'NOT_FOUND' | 'CONFLICT' };

/** Counter deltas for moving an entry between tabs. */
function moveDelta(from: EntryStatus, to: EntryStatus): Record<string, number> {
  const delta: Record<string, number> = {};
  const a = statusKey(from);
  const b = statusKey(to);
  if (a) delta[a] = (delta[a] ?? 0) - 1;
  if (b) delta[b] = (delta[b] ?? 0) + 1;
  if (from === 'spam' && to !== 'spam') delta.completes = 1;
  if (to === 'spam' && from !== 'spam') delta.completes = -1;
  return delta;
}

/** True for the folders that hide an entry from reports (spam, trash). */
function isSetAside(status: EntryStatus): boolean {
  return status === 'spam' || status === 'trash';
}

/**
 * Changes one entry's status (new/read/spam/trash). DB: 2–3 + hooks; 3 retries on conflict.
 * Into spam or trash: `entry.beforeDelete` first (old status still stored). Out of them: `entry.afterRestore` after.
 */
export async function changeStatus(deps: EngineDeps, entryId: string, to: EntryStatus): Promise<StatusChange> {
  let hookRan = false;
  for (let attempt = 0; attempt < 3; attempt++) {
    const hit = await deps.repo.entries.getVersioned(entryId);
    if (!hit) return { ok: false, code: 'NOT_FOUND' };
    const from = hit.doc.status;
    if (from === to) return { ok: true, from, to };
    const now = deps.clock.now();
    const patch: Partial<EntryDoc> = { status: to };
    if (isSetAside(to) && !isSetAside(from) && !hookRan) {
      hookRan = true;
      await deps.hooks.beforeDelete({ id: entryId, formId: hit.doc.formId, reason: to === 'spam' ? 'spam' : 'trash' });
    }
    if (to === 'spam') patch.spamReason = 'manual';
    // The spam/trash grace period starts when the entry is moved there (retention purges by `expiresAt`).
    if (isSetAside(to)) patch.expiresAt = iso(now + deps.config.spamRetentionDays * DAY_MS);
    else if (isSetAside(from)) {
      const form = await deps.repo.forms.get(hit.doc.formId);
      const days = form?.settings.retentionDays ?? null;
      if (from === 'spam') patch.spamReason = null;
      patch.expiresAt = days ? iso(Date.parse(hit.doc.createdAt) + days * DAY_MS) : null;
    }
    if (!(await deps.repo.entries.update(entryId, patch, hit.revision))) continue;
    await deps.repo.counters.increment(hit.doc.formId, dayKey(Date.parse(hit.doc.createdAt)), moveDelta(from, to));
    if (isSetAside(from) && !isSetAside(to)) {
      await deps.hooks.afterRestore({ id: entryId, formId: hit.doc.formId, reason: 'restore' });
    }
    return { ok: true, from, to };
  }
  return { ok: false, code: 'CONFLICT' };
}

/** Writes the outbox doc of a restored ("Not spam") entry and starts delivery. DB: 3–4. */
export async function sendNotificationsFor(deps: EngineDeps, entryId: string, used = 0): Promise<boolean> {
  const entry = await deps.repo.entries.get(entryId);
  const form = entry ? await deps.repo.forms.get(entry.formId) : null;
  const revision = entry && form ? await deps.repo.revisions.get(entry.formId, entry.formRev) : null;
  if (!entry || !form || !revision || entry.status === 'spam') return false;
  const queued = await enqueue(deps, entryId, entry.formId, buildTargets(form, revision, entry.answers, []));
  if (queued) deliverAfter(deps, queued.id, queued.job, { entry, form, revision }, used + 4);
  return queued !== null;
}

/** Deletes entries with their files, outbox docs and add-on data. DB: 1 read + 2 deletes + 1 counter per day. */
export async function deleteEntries(
  deps: EngineDeps,
  ids: string[],
  reason: 'delete' | 'retention' = 'delete',
): Promise<number> {
  const batch = [...new Set(ids)].slice(0, MAX_PAGE_SIZE);
  const found = await deps.repo.entries.getMany(batch);
  const perDay = new Map<string, Record<string, number>>();
  for (const [id, doc] of found) {
    await deps.hooks.beforeDelete({ id, formId: doc.formId, reason });
    await deleteEntryFiles(deps, doc.files);
    const key = statusKey(doc.status);
    if (key) {
      const day = `${doc.formId}|${dayKey(Date.parse(doc.createdAt))}`;
      const d = perDay.get(day) ?? {};
      d[key] = (d[key] ?? 0) - 1;
      perDay.set(day, d);
    }
  }
  const ok = [...found.keys()];
  const count = await deps.repo.entries.deleteMany(ok);
  await deps.repo.outbox.deleteMany(ok.map((id) => `${DOC_ID_PREFIX.job}${id}`));
  for (const [k, delta] of perDay) {
    const [formId, day] = k.split('|') as [string, string];
    await deps.repo.counters.increment(formId, day, delta);
  }
  return count;
}
