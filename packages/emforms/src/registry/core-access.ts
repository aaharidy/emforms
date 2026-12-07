/**
 * Core Data Access for Add-ons (`c.core`, apiVersion 1.1)
 *
 * Read-only view over the core repository. Windows are bounded and read oldest first on the entries index.
 */

/**
 * Internal Dependencies
 */
import { type CounterDoc, MAX_PAGE_SIZE } from '@emforms/schema';
import type { AddonCoreAccess, EntryWindowQuery } from '@emforms/sdk';
import type { FormsRepository } from '@/engine/ports';

/** Checks a window query; throws `RangeError` for an unbounded or reversed window. */
function checkWindow(q: EntryWindowQuery): void {
  if (!q.from || !q.to || q.from >= q.to) throw new RangeError('entries.window needs from < to');
  if (!Number.isInteger(q.limit) || q.limit < 1) throw new RangeError('entries.window needs a limit of 1-100');
}

/** Builds `c.core` over a repository. No query until a method is called. */
export function createCoreAccess(repo: FormsRepository): AddonCoreAccess {
  return {
    forms: {
      /** One form. DB: 1. */
      get: (formId) => repo.forms.get(formId),
      /** All forms. DB: 1-2. */
      list: () => repo.forms.listAll(),
    },
    revisions: {
      /** One revision. DB: 0-1 (isolate cache). */
      get: (formId, rev) => repo.revisions.get(formId, rev),
    },
    entries: {
      /** One entry. DB: 1. */
      get: (entryId) => repo.entries.get(entryId),
      /** One page of a bounded window, oldest first. DB: 1. */
      async window(q) {
        checkWindow(q);
        const page = await repo.entries.page({
          formId: q.formId,
          status: q.status,
          from: q.from,
          to: q.to,
          limit: Math.min(q.limit, MAX_PAGE_SIZE),
          order: 'asc',
          ...(q.cursor ? { cursor: q.cursor } : {}),
        });
        return {
          items: page.items.map((i) => ({ id: i.id, data: i.doc })),
          ...(page.cursor ? { cursor: page.cursor } : {}),
          hasMore: page.hasMore,
        };
      },
    },
    counters: {
      /** Day docs by `yyyymmdd`. DB: 1 per 100 days. */
      async getMany(formId, days) {
        const out = new Map<string, CounterDoc>();
        for (const doc of await repo.counters.range(formId, [...new Set(days)])) out.set(doc.day, doc);
        return out;
      },
    },
  };
}
