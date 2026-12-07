/**
 * Admin Repository
 *
 * The engine's `FormsRepository` (from `enginePorts`) plus the few admin-only reads it does not have:
 * form delete, revision lists, multi-status and unsorted batch pages.
 */

/**
 * EmDash / Astro Dependencies
 */
import type { KVAccess, StorageCollection } from 'emdash';

/**
 * Internal Dependencies
 */
import { DOC_ID_PREFIX, type EntryDoc, type FormRevision, migrateEntryDoc } from '@emforms/schema';
import type { EntryPatch, FormsRepository } from '@/engine/ports';
import { createLinkRedirects, type LinksCtx } from './link-redirects';
import type { AdminRepository, EntryPage, EntryPageQuery } from './repo-types';

/** The raw collections the admin extras touch. */
interface RawStorage {
  /** `forms`. */
  forms: StorageCollection;
  /** `form_revisions`. */
  form_revisions: StorageCollection;
  /** `entries`. */
  entries: StorageCollection;
}

/** Context parts the adapter needs. */
export interface RepoCtx extends LinksCtx {
  /** Plugin storage. */
  storage: unknown;
  /** Plugin KV. */
  kv: KVAccess;
}

/** Splits a list into chunks of `size`. */
export function chunk<T>(list: readonly T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
  return out;
}

/** Reads a stored entry through the schema migrator. */
function toEntry(raw: unknown): EntryDoc | null {
  const r = migrateEntryDoc(raw);
  return r.ok ? r.doc : null;
}

/** Unsorted batch of some statuses inside a window (deletes: no sort over the range). DB: 1. */
async function batchPage(entries: StorageCollection, q: EntryPageQuery): Promise<EntryPage> {
  const status = q.statuses.length === 1 ? q.statuses[0] : q.statuses.length ? { in: q.statuses } : undefined;
  const res = await entries.query({
    where: { formId: q.formId, ...(status ? { status } : {}), createdAt: { gte: q.from, lt: q.to } } as never,
    limit: Math.min(q.limit, 100),
  });
  const items = res.items.flatMap((i) => {
    const doc = toEntry(i.data);
    return doc ? [{ id: i.id, doc }] : [];
  });
  return { items, cursor: null, hasMore: res.hasMore };
}

/** Builds the admin repository over the engine repository and the plugin ctx. */
export function createAdminRepository(repo: FormsRepository, ctx: RepoCtx): AdminRepository {
  const raw = ctx.storage as RawStorage;
  return {
    forms: {
      get: (id) => repo.forms.get(id),
      getVersioned: (id) => repo.forms.getVersioned(id),
      listAll: () => repo.forms.listAll(),
      save: (id, doc, expected) => repo.forms.save(id, doc, expected),
      idForSlug: (slug) => repo.forms.idForSlug(slug),
      claimSlug: (slug, formId) => repo.forms.claimSlug(slug, formId),
      releaseSlug: (slug, formId) => repo.forms.releaseSlug(slug, formId),
      /** Deletes the form doc. DB: 1. */
      remove: async (id) => {
        await raw.forms.delete(id);
      },
    },
    revisions: {
      get: (formId, rev) => repo.revisions.get(formId, rev),
      insert: (rev) => repo.revisions.insert(rev),
      /** DB: 1 per 100 revisions. */
      getMany: async (formId, revs) => {
        const out: FormRevision[] = [];
        for (const part of chunk(revs, 100)) {
          const map = await raw.form_revisions.getMany(part.map((r) => `${formId}:${r}`));
          for (const value of map.values()) out.push(value as FormRevision);
        }
        return out.sort((a, b) => b.rev - a.rev);
      },
      /** DB: 1 per 100 revisions. */
      removeAll: async (formId, upTo) => {
        const ids = Array.from({ length: upTo }, (_, i) => `${formId}:${i + 1}`);
        for (const part of chunk(ids, 100)) await raw.form_revisions.deleteMany(part);
      },
    },
    entries: {
      get: (id) => repo.entries.get(id),
      /** DB: 1 per 100 ids. */
      getMany: async (ids) => {
        const out: Array<{ id: string; doc: EntryDoc }> = [];
        for (const part of chunk(ids, 100)) {
          for (const [id, doc] of await repo.entries.getMany(part)) out.push({ id, doc });
        }
        return out;
      },
      /** One status: the engine page (newest first). Several statuses or `order: none`: an admin batch page. */
      page: async (q) => {
        if (q.order === 'none' || q.statuses.length !== 1) return batchPage(raw.entries, q);
        return repo.entries.page({
          formId: q.formId,
          status: q.statuses[0] ?? 'new',
          from: q.from,
          to: q.to,
          limit: q.limit,
          ...(q.cursor ? { cursor: q.cursor } : {}),
        });
      },
      /** Star/unstar with a revision check, bounded retry. DB: 2. */
      update: async (id, patch) => {
        for (let attempt = 0; attempt < 3; attempt += 1) {
          const hit = await repo.entries.getVersioned(id);
          if (!hit) return false;
          if (await repo.entries.update(id, patch as EntryPatch, hit.revision)) return true;
        }
        return false;
      },
      deleteMany: (ids) => repo.entries.deleteMany(ids),
    },
    counters: {
      increment: (formId, day, delta) => repo.counters.increment(formId, day, delta),
      range: (formId, days) => repo.counters.range(formId, days),
    },
    outbox: {
      get: (entryId) => repo.outbox.get(`${DOC_ID_PREFIX.job}${entryId}`),
      put: (job) => repo.outbox.put(`${DOC_ID_PREFIX.job}${job.entryId}`, job),
      /** DB: 1 per 100 ids. */
      deleteForEntries: async (entryIds) => {
        for (const part of chunk(entryIds, 100)) {
          await repo.outbox.deleteMany(part.map((id) => `${DOC_ID_PREFIX.job}${id}`));
        }
      },
    },
    kv: {
      get: (key) => ctx.kv.get(key),
      set: (key, value) => ctx.kv.set(key, value),
      recentDeliveries: (formId) => repo.shortLived.recentDeliveries(formId),
    },
    links: createLinkRedirects(ctx),
  };
}
