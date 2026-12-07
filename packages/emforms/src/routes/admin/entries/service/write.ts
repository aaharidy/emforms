/**
 * Entries: Write Use Cases
 *
 * Status moves go through the engine's `changeStatus` (keeps tab counters and spam/complete counts right);
 * deletes through `deleteEntries` (files, outbox doc, add-on `entry.beforeDelete`); "Not spam → send now"
 * through `sendNotificationsFor`.
 */

/**
 * Internal Dependencies
 */
import type { EntryDoc, EntryStatus } from '@emforms/schema';
import type { EngineDeps } from '@/engine/deps';
import { changeStatus, deleteEntries as engineDelete, sendNotificationsFor } from '@/engine/entries';
import type { AdminRepository } from '@/routes/admin/shared/repo-types';
import type { BatchResult, UpdateResult } from '@/routes/admin/types';
import type { UpdateAction } from '../inputs';
import { FOLDER_STATUSES } from './read';

/** Whole-history window for batch deletes (unsorted, so no range sort). */
export const ALL_TIME = { from: '2000-01-01T00:00:00.000Z', to: '2999-01-01T00:00:00.000Z' } as const;

/** Status an action moves an entry to, or null when it does not apply. */
export function targetStatus(doc: EntryDoc, action: UpdateAction): EntryStatus | null {
  switch (action) {
    case 'read':
      return doc.status === 'new' ? 'read' : null;
    case 'unread':
      return doc.status === 'read' ? 'new' : null;
    case 'spam':
      return doc.status === 'spam' ? null : 'spam';
    case 'not_spam':
      return doc.status === 'spam' ? 'new' : null;
    case 'trash':
      return doc.status === 'trash' ? null : 'trash';
    case 'restore':
      return doc.status === 'trash' ? 'read' : null;
    default:
      return null;
  }
}

/** Applies one action to up to 20 entries. DB: about 3 per entry. */
export async function updateEntries(
  repo: AdminRepository,
  deps: EngineDeps,
  input: { ids: string[]; action: UpdateAction; notify: boolean },
): Promise<UpdateResult> {
  const rows = await repo.entries.getMany(input.ids);
  let updated = 0;
  for (const { id, doc } of rows) {
    if (input.action === 'star' || input.action === 'unstar') {
      const starred = input.action === 'star';
      if (doc.starred !== starred && (await repo.entries.update(id, { starred }))) updated += 1;
      continue;
    }
    const to = targetStatus(doc, input.action);
    if (!to) continue;
    const out = await changeStatus(deps, id, to);
    if (!out.ok) continue;
    updated += 1;
    if (input.action === 'not_spam' && input.notify) await sendNotificationsFor(deps, id);
  }
  return { updated };
}

/** Deletes entries (files, outbox doc, add-on data, counters) through the engine, 100 per call. */
export async function deleteEntries(deps: EngineDeps, ids: string[]): Promise<BatchResult> {
  return { removed: await engineDelete(deps, ids), done: true };
}

/** Empties Spam or Trash, 100 per call. DB: about 4 + 3 per entry. */
export async function emptyFolder(
  repo: AdminRepository,
  deps: EngineDeps,
  input: { formId: string; folder: 'spam' | 'trash' },
): Promise<BatchResult> {
  const page = await repo.entries.page({
    formId: input.formId,
    statuses: FOLDER_STATUSES[input.folder],
    ...ALL_TIME,
    limit: 100,
    order: 'none',
  });
  if (!page.items.length) return { removed: 0, done: true };
  const removed = await engineDelete(
    deps,
    page.items.map((i) => i.id),
  );
  return { removed, done: !page.hasMore };
}
