/**
 * Storage Contract Barrel
 */

export {
  COLLECTION_NAME_PATTERN,
  CORE_COLLECTION_NAMES,
  CORE_COLLECTIONS,
  type CollectionSpec,
  type CoreCollectionName,
  countIndexes,
  type IndexSpec,
} from './collections';
export { addonEnabledKey, addonKvKey, KV_PREFIX, STATE_KEY } from './kv-keys';
