/**
 * Add-on On/Off State
 *
 * In-isolate flag first, then the core KV copy (cached 60 s), else on (ARCHITECTURE §9.2 gate).
 */

/**
 * Internal Dependencies
 */
import { addonEnabledKey } from '@emforms/schema';
import { getRegistry } from '@emforms/sdk';

/** Minimal KV shape the helpers need. */
interface KvLike {
  /** Reads a value. */
  get<T>(key: string): Promise<T | null>;
  /** Writes a value. */
  set(key: string, value: unknown): Promise<void>;
}

/** Per-isolate cache of the KV copy. */
const cache = new Map<string, { value: boolean; at: number }>();

/** Cache life in ms. */
function ttlMs(): number {
  return 60_000;
}

/** True when the add-on may run. DB: 0-1 query. */
export async function isAddonEnabled(kv: KvLike, addonId: string, now: number = Date.now()): Promise<boolean> {
  const override = getRegistry().enabledOverride.get(addonId);
  if (override !== undefined) return override;
  const hit = cache.get(addonId);
  if (hit && now - hit.at < ttlMs()) return hit.value;
  const value = (await kv.get<boolean>(addonEnabledKey(addonId))) ?? true;
  cache.set(addonId, { value, at: now });
  return value;
}

/** Saves the KV copy and refreshes this isolate's cache. DB: 1 query. */
export async function saveAddonEnabled(
  kv: KvLike,
  addonId: string,
  value: boolean,
  now: number = Date.now(),
): Promise<void> {
  await kv.set(addonEnabledKey(addonId), value);
  cache.set(addonId, { value, at: now });
}
