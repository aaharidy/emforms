/**
 * Forms + Revisions Repositories
 *
 * `forms` has no index (few per site; list all). Slugs live in KV (`slug:<slug>`). Revisions are immutable and cached per isolate.
 */

/**
 * EmDash / Astro Dependencies
 */
import type { KVAccess, StorageCollection } from 'emdash';

/**
 * Internal Dependencies
 */
import type { FormDoc, FormRevision } from '@emforms/schema';
import type { FormsRepo, RevisionsRepo } from '@/engine/ports';
import { slugKey } from './kv-keys';
import { readForm, readRevision } from './migrate';

/** Max forms read by `listAll` (10 pages of 100). */
const MAX_FORMS = 1000;

/** Per-isolate revision cache (immutable docs). */
const revisionCache = new Map<string, FormRevision>();

/** Clears the revision cache (tests). */
export function resetRevisionCache(): void {
  revisionCache.clear();
}

/** Builds the forms repo. */
export function createFormsRepo(forms: StorageCollection, kv: KVAccess): FormsRepo {
  return {
    /** Reads one form. DB: 1. */
    async get(id) {
      return readForm(await forms.get(id));
    },
    /** Reads one form with its revision. DB: 1. */
    async getVersioned(id) {
      const hit = await forms.getVersioned(id);
      const doc = hit ? readForm(hit.value) : null;
      return hit && doc ? { doc, revision: hit.revision } : null;
    },
    /** Lists every form. DB: 1 per 100 forms. */
    async listAll() {
      const out: Array<{ id: string; doc: FormDoc }> = [];
      let cursor: string | undefined;
      do {
        const page = await forms.query({ limit: 100, ...(cursor ? { cursor } : {}) });
        for (const item of page.items) {
          const doc = readForm(item.data);
          if (doc) out.push({ id: item.id, doc });
        }
        cursor = page.hasMore ? page.cursor : undefined;
      } while (cursor && out.length < MAX_FORMS);
      return out;
    },
    /** Compare-and-set write. DB: 1. */
    async save(id, doc, expectedRevision) {
      return (await forms.compareAndSet(id, expectedRevision, doc)).applied;
    },
    /** Slug → form id. DB: 1. */
    async idForSlug(slug) {
      return kv.get<string>(slugKey(slug));
    },
    /** Claims a slug once. DB: 1, or 2 when taken. */
    async claimSlug(slug, formId) {
      const key = slugKey(slug);
      if ((await kv.compareAndSet(key, null, formId)).applied) return true;
      return (await kv.get<string>(key)) === formId;
    },
    /** Frees the slug when this form owns it. DB: 1–2. */
    async releaseSlug(slug, formId) {
      const hit = await kv.getVersioned<string>(slugKey(slug));
      if (hit && hit.value === formId) await kv.compareAndDelete(slugKey(slug), hit.revision);
    },
  };
}

/** Builds the revisions repo. */
export function createRevisionsRepo(revisions: StorageCollection, scope: string): RevisionsRepo {
  return {
    /** Reads a revision. DB: 0 cached, else 1. */
    async get(formId, rev) {
      const id = `${formId}:${rev}`;
      const cacheId = `${scope}:${id}`;
      const hit = revisionCache.get(cacheId);
      if (hit) return hit;
      const doc = readRevision(await revisions.get(id));
      if (doc) revisionCache.set(cacheId, doc);
      return doc;
    },
    /** Inserts once. DB: 1. */
    async insert(rev) {
      return (await revisions.compareAndSet(`${rev.formId}:${rev.rev}`, null, rev)).applied;
    },
  };
}
