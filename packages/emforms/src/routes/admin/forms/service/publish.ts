/**
 * Forms: Publish and Delete
 */

/**
 * Internal Dependencies
 */
import type { EngineDeps } from '@/engine/deps';
import { deleteEntries } from '@/engine/entries';
import { publishForm as enginePublish } from '@/engine/forms';
import { AdminValidationError, ConflictError, NotFoundError, SlugTakenError } from '@/routes/admin/shared/errors';
import type { AdminRepository } from '@/routes/admin/shared/repo-types';
import type { BatchResult, SaveResult } from '@/routes/admin/types';
import { checkForm } from '../validate';
import { assertAddonSettings } from './settings-check';
import { loadForWrite } from './write';

/** Publishes the draft (publish-mode and add-on settings checks first, then the engine writes the revision). DB: 6-8 + add-ons. */
export async function publishForm(
  repo: AdminRepository,
  deps: EngineDeps,
  input: { id: string; revision: string },
): Promise<SaveResult> {
  const v = await loadForWrite(repo, input.id, input.revision);
  const problems = checkForm(v.doc.draft, v.doc.settings, 'publish').errors;
  if (problems.length) throw new AdminValidationError('Fix these problems before you publish.', problems);
  await assertAddonSettings(deps, input.id, v.doc.draft, v.doc.settings);
  const out = await enginePublish(deps, input.id);
  if (!out.ok && out.code === 'SLUG_TAKEN') {
    throw new SlugTakenError('Another form uses this link. Change it in Share, then publish.', { path: 'slug' });
  }
  if (!out.ok) throw new ConflictError('Another publish ran at the same time. Try again.');
  if (v.doc.publishedRev === null) await repo.links.claim(out.doc.slug);
  const fresh = await repo.forms.getVersioned(input.id);
  return { revision: fresh?.revision ?? '', updatedAt: out.doc.updatedAt, rev: out.doc.publishedRev ?? 1 };
}

/** Whole history window for batch deletes. */
const FAR_FUTURE = '2999-01-01T00:00:00.000Z';

/** Deletes a form in batches: 100 entries per call through the engine (files, outbox, add-on hooks), then the form. DB: 3-8 per call. */
export async function deleteFormBatch(repo: AdminRepository, deps: EngineDeps, id: string): Promise<BatchResult> {
  const doc = await repo.forms.get(id);
  if (!doc) throw new NotFoundError('This form no longer exists.');
  const from = new Date(Date.parse(doc.createdAt) - 86_400_000).toISOString();
  const page = await repo.entries.page({ formId: id, statuses: [], from, to: FAR_FUTURE, limit: 100, order: 'none' });
  if (page.items.length) {
    const removed = await deleteEntries(
      deps,
      page.items.map((i) => i.id),
    );
    return { removed, done: false };
  }
  await repo.revisions.removeAll(id, doc.publishedRev ?? 0);
  await repo.forms.releaseSlug(doc.slug, id);
  await repo.links.drop(doc.slug);
  await repo.forms.remove(id);
  return { removed: 0, done: true };
}
