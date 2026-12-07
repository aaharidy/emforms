/**
 * Core Storage Declaration
 *
 * Turns the schema contract (`CORE_COLLECTIONS`) into EmDash's `storage` config. Add-on collections are merged by `registry/`.
 */

/**
 * Internal Dependencies
 */
import { CORE_COLLECTIONS } from '@emforms/schema';

/** EmDash storage config shape for one collection. */
export interface StorageDeclaration {
  /** Declared indexes. */
  indexes: Array<string | string[]>;
  /** Unique indexes. */
  uniqueIndexes?: string[];
}

/** Builds the core collections for `definePlugin({ storage })`. */
export function coreStorage(): Record<string, StorageDeclaration> {
  const out: Record<string, StorageDeclaration> = {};
  for (const [name, spec] of Object.entries(CORE_COLLECTIONS)) {
    out[name] = { indexes: spec.indexes.map((i) => (typeof i === 'string' ? i : [...i])) };
  }
  return out;
}
