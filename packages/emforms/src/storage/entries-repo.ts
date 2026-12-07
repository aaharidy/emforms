/**
 * Entries Repository
 *
 * Index `[formId, status, createdAt]`. Every page reads a bounded `createdAt` window (EmDash sorts the whole matching range).
 */

/**
 * EmDash / Astro Dependencies
 */
import type { StorageCollection } from 'emdash';

/**
 * Internal Dependencies
 */
import { type EntryDoc, MAX_PAGE_SIZE } from '@emforms/schema';
import type { EntriesRepo, Versioned } from '@/engine/ports';
import { readEntry } from './migrate';

/** Builds the entries repo; remembers versioned reads of this request so `update` costs 1 query. */
export function createEntriesRepo(entries: StorageCollection): EntriesRepo {
  const seen = new Map<string, Versioned<EntryDoc>>();
  return {
    /** Insert once. DB: 1. */
    async insertOnce(id, doc) {
      return (await entries.compareAndSet(id, null, doc)).applied;
    },
    /** Reads one entry. DB: 1. */
    async get(id) {
      return readEntry(await entries.get(id));
    },
    /** Reads one entry with its revision. DB: 1. */
    async getVersioned(id) {
      const hit = await entries.getVersioned(id);
      const doc = hit ? readEntry(hit.value) : null;
      if (!hit || !doc) return null;
      const v = { doc, revision: hit.revision };
      seen.set(id, v);
      return v;
    },
    /** Reads up to 100 entries. DB: 1. */
    async getMany(ids) {
      const found = await entries.getMany(ids.slice(0, MAX_PAGE_SIZE));
      const out = new Map<string, EntryDoc>();
      for (const [id, raw] of found) {
        const doc = readEntry(raw);
        if (doc) out.set(id, doc);
      }
      return out;
    },
    /** One bounded page, newest first unless `order: 'asc'`. DB: 1. */
    async page({ formId, status, from, to, cursor, limit, order = 'desc' }) {
      if (!from || !to || from >= to) throw new RangeError('entries.page needs a bounded createdAt window');
      const res = await entries.query({
        where: { formId, status, createdAt: { gte: from, lt: to } },
        orderBy: { createdAt: order },
        limit: Math.max(1, Math.min(limit, MAX_PAGE_SIZE)),
        ...(cursor ? { cursor } : {}),
      });
      return {
        items: res.items.flatMap((i) => {
          const doc = readEntry(i.data);
          return doc ? [{ id: i.id, doc }] : [];
        }),
        cursor: res.cursor ?? null,
        hasMore: res.hasMore,
      };
    },
    /** Patch with a revision check. DB: 1 after `getVersioned` in this request, else 2. */
    async update(id, patch, expectedRevision) {
      let current = seen.get(id);
      if (!current || current.revision !== expectedRevision) {
        const hit = await entries.getVersioned(id);
        if (!hit || hit.revision !== expectedRevision) return false;
        const doc = readEntry(hit.value);
        if (!doc) return false;
        current = { doc, revision: hit.revision };
      }
      const next = { ...current.doc, ...patch };
      const res = await entries.compareAndSet(id, expectedRevision, next);
      if (res.applied) seen.set(id, { doc: next, revision: res.revision });
      return res.applied;
    },
    /** Deletes by id. DB: 1. */
    async deleteMany(ids) {
      for (const id of ids) seen.delete(id);
      return ids.length ? entries.deleteMany(ids) : 0;
    },
  };
}
