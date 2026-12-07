/**
 * Storage Barrel
 *
 * `createRepository(ctx)`: the plugin-storage adapter of `engine/ports.ts`. The only code that touches `ctx.storage` / `ctx.kv`.
 */

/**
 * Internal Dependencies
 */
import type { FormsRepository, SecretStore } from '@/engine/ports';
import { createCountersRepo } from './counters-repo';
import { createEntriesRepo } from './entries-repo';
import { createFormsRepo, createRevisionsRepo } from './forms-repo';
import { metered, type QueryMeter } from './meter';
import { createJobsRepo, createOutboxRepo } from './outbox-repo';
import { createShortLivedRepo } from './short-lived-repo';
import type { CoreCollections, StorageCtx } from './types';

export { coreStorage, type StorageDeclaration } from './collections';
export { CORE_COUNTER_KEYS } from './counters-repo';
export { resetRevisionCache } from './forms-repo';
export { createMeter, metered, type QueryMeter } from './meter';
export type { StorageCtx } from './types';

/** Cache scope of this site (one per isolate in production). */
const SITE_SCOPE = 'emforms';

/** Builds the repository over the plugin ctx; pass a meter to count queries. */
export function createRepository(ctx: StorageCtx, meter?: QueryMeter): FormsRepository {
  const s = ctx.storage as CoreCollections;
  const kv = metered(ctx.kv, meter);
  return {
    forms: createFormsRepo(metered(s.forms, meter), kv),
    revisions: createRevisionsRepo(metered(s.form_revisions, meter), SITE_SCOPE),
    entries: createEntriesRepo(metered(s.entries, meter)),
    counters: createCountersRepo(metered(s.counters, meter)),
    outbox: createOutboxRepo(metered(s.outbox, meter)),
    shortLived: createShortLivedRepo(kv),
    jobs: createJobsRepo(metered(s.jobs, meter)),
  };
}

/** Builds the KV-backed secret store for HMAC keys. */
export function createSecretStore(ctx: StorageCtx, meter?: QueryMeter): SecretStore {
  const kv = metered(ctx.kv, meter);
  return {
    scope: SITE_SCOPE,
    /** Reads a secret. DB: 1. */
    get: (key) => kv.get<string>(key),
    /** Creates once. DB: 1. */
    createIfAbsent: async (key, value) => (await kv.compareAndSet(key, null, value)).applied,
  };
}
