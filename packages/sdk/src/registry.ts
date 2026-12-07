/**
 * Add-on Registry
 *
 * Lives on `globalThis[Symbol.for("emforms.registry.v1")]`, so duplicate package copies share it.
 * Ported from the spike (S2 passed: registry filled before the core's `createPlugin()`, both plugin orders).
 */

/**
 * Internal Dependencies
 */
import type { AddonDefinition, AddonRenderChunk } from './types/addon';

/** Shape of the shared registry. */
export interface AddonRegistry {
  /** Add-ons by id, in registration order. */
  addons: Map<string, AddonDefinition>;
  /** Server render chunks by id. */
  chunks: Map<string, AddonRenderChunk>;
  /** In-isolate on/off flags set by plugin activate/deactivate hooks (win over the KV copy). */
  enabledOverride: Map<string, boolean>;
}

/** Registry key; never change it (all copies must agree). */
function registryKey(): symbol {
  return Symbol.for('emforms.registry.v1');
}

/** Returns the process-wide registry, creating it on first use. */
export function getRegistry(): AddonRegistry {
  const g = globalThis as unknown as Record<symbol, AddonRegistry | undefined>;
  const key = registryKey();
  let registry = g[key];
  if (!registry) {
    registry = { addons: new Map(), chunks: new Map(), enabledOverride: new Map() };
    g[key] = registry;
  }
  return registry;
}

/** Registers an add-on at module top level and returns it. Only call `@emforms/sdk` there, never `emdash`. */
export function defineAddon<T extends AddonDefinition>(def: T): T {
  getRegistry().addons.set(def.id, def);
  return def;
}

/** Lists every registered add-on, in registration order. */
export function listAddons(): AddonDefinition[] {
  return [...getRegistry().addons.values()];
}

/** Returns one add-on by id. */
export function getAddon(id: string): AddonDefinition | undefined {
  return getRegistry().addons.get(id);
}

/** Registers a server render chunk; called from an add-on's `componentsEntry`. */
export function registerRenderChunk(chunk: AddonRenderChunk): void {
  getRegistry().chunks.set(chunk.id, chunk);
}

/** Lists registered render chunks. */
export function listRenderChunks(): AddonRenderChunk[] {
  return [...getRegistry().chunks.values()];
}
