/**
 * Core Storage Collections (contract)
 *
 * Names and indexes of every core collection under plugin id `emforms` (ARCHITECTURE §5, D34).
 * Names are never renamed. A new index is a reviewed change: core + all add-ons may declare at most `INDEX_BUDGET` (5).
 */

/** One declared index: a field, or a composite list of fields. */
export type IndexSpec = string | readonly string[];

/** Contract for one collection. */
export interface CollectionSpec {
  /** Declared indexes (EmDash creates them in the scheduler tick). */
  readonly indexes: readonly IndexSpec[];
  /** Doc id shape, for docs and tests. */
  readonly docId: string;
  /** What the collection holds. */
  readonly holds: string;
}

/** The 7 core collections. v1 uses 2 of the 5-index budget here (Pro uses 1 more). */
export const CORE_COLLECTIONS = {
  forms: { indexes: [], docId: 'frm_<ulid>', holds: 'FormDoc (slug map lives in KV `slug:<slug>`)' },
  form_revisions: { indexes: [], docId: '<formId>:<rev>', holds: 'FormRevision, immutable' },
  entries: {
    indexes: [['formId', 'status', 'createdAt']],
    docId: 'ent_<...> (ARCHITECTURE §6.2)',
    holds: 'EntryDoc',
  },
  counters: { indexes: [], docId: '<formId>:<yyyymmdd>', holds: 'CounterDoc (read a range with getMany)' },
  outbox: { indexes: [['state', 'runAt']], docId: 'job_<entryId>', holds: 'OutboxJob, one per entry' },
  connections: { indexes: [], docId: 'con_<ulid>', holds: 'ConnectionDoc (few; list all)' },
  jobs: { indexes: [], docId: '<kind>:<id>', holds: 'JobDoc (few; list all)' },
} as const satisfies Record<string, CollectionSpec>;

/** One core collection name. */
export type CoreCollectionName = keyof typeof CORE_COLLECTIONS;

/** Collection names, in declaration order. */
export const CORE_COLLECTION_NAMES = Object.keys(CORE_COLLECTIONS) as CoreCollectionName[];

/** Pattern for collection names: snake_case, add-on ones prefixed `<addonId>_`. */
export const COLLECTION_NAME_PATTERN = /^[a-z][a-z0-9_]{0,62}$/;

/** Counts declared indexes in a set of collections. */
export function countIndexes(collections: Record<string, { readonly indexes: readonly IndexSpec[] }>): number {
  return Object.values(collections).reduce((sum, c) => sum + c.indexes.length, 0);
}
