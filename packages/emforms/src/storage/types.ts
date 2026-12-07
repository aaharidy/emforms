/**
 * Storage Adapter Types
 *
 * The slice of EmDash's `ctx` the adapter needs (kept narrow so tests can fake it).
 */

/**
 * EmDash / Astro Dependencies
 */
import type { KVAccess, StorageCollection } from 'emdash';

/** Collections the core declares. */
export interface CoreCollections {
  /** `forms`. */
  forms: StorageCollection;
  /** `form_revisions`. */
  form_revisions: StorageCollection;
  /** `entries`. */
  entries: StorageCollection;
  /** `counters`. */
  counters: StorageCollection;
  /** `outbox`. */
  outbox: StorageCollection;
  /** `connections`. */
  connections: StorageCollection;
  /** `jobs`. */
  jobs: StorageCollection;
}

/** What `createRepository` reads from the plugin ctx. */
export interface StorageCtx {
  /** Plugin storage. */
  storage: unknown;
  /** Plugin KV. */
  kv: KVAccess;
}
