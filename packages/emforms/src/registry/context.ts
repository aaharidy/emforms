/**
 * Add-on Context Builder
 *
 * Gives an add-on a narrow view of the core ctx; all data stays under plugin id `emforms` (ported from the spike).
 */

/**
 * EmDash / Astro Dependencies
 */
import type { PluginContext } from 'emdash';

/**
 * Internal Dependencies
 */
import type { AddonAccess, AddonCollection, AddonContext, AddonDefinition, AddonFormToken } from '@emforms/sdk';
import { addonKvKey } from '@emforms/schema';
import { createRepository } from '@/storage';
import { createCoreAccess } from './core-access';
import { createAddonSecrets } from './secrets';

/** Core collection name of an add-on collection. */
export function addonCollection(addonId: string, name: string): string {
  return `${addonId}_${name}`;
}

/** Core settings key of an add-on setting. */
export function addonSettingKey(addonId: string, key: string): string {
  return `${addonId}.${key}`;
}

/** Route ctx fields the dispatcher reads. */
export type RouteCtx = PluginContext & { input?: unknown; request?: Request; user?: { id: string; role: number } };

/** Public origin: `siteUrl` (EmDash `ctx.site.url`), else the request origin, else null. */
export function siteOrigin(ctx: RouteCtx): string | null {
  for (const url of [ctx.site?.url, ctx.request?.url]) {
    if (!url) continue;
    try {
      const origin = new URL(url).origin;
      if (origin !== 'null') return origin;
    } catch {
      // not a URL: try the next one
    }
  }
  return null;
}

/** Builds the add-on context over the core ctx (`token` only for routes with `token: 'required'`). */
export function buildAddonContext(
  ctx: RouteCtx,
  def: AddonDefinition,
  token?: AddonFormToken,
  access: AddonAccess = { entries: false },
): AddonContext {
  const all = ctx.storage as unknown as Record<string, AddonCollection>;
  const storage: Record<string, AddonCollection> = {};
  for (const name of Object.keys(def.storage ?? {})) {
    const collection = all[addonCollection(def.id, name)];
    if (collection) storage[name] = collection;
  }
  const prefix = addonKvKey(def.id, '');
  const base: AddonContext = {
    addonId: def.id,
    pluginId: ctx.plugin.id,
    storage,
    kv: {
      get: (k) => ctx.kv.get(addonKvKey(def.id, k)),
      set: (k, v) => ctx.kv.set(addonKvKey(def.id, k), v),
      delete: (k) => ctx.kv.delete(addonKvKey(def.id, k)),
      list: async (p = '') =>
        (await ctx.kv.list(prefix + p)).map((e) => ({ key: e.key.slice(prefix.length), value: e.value })),
    },
    settings: { get: (k) => ctx.settings.get(addonSettingKey(def.id, k)) },
    log: {
      debug: (m, d) => ctx.log.debug(`[${def.id}] ${m}`, d),
      info: (m, d) => ctx.log.info(`[${def.id}] ${m}`, d),
      warn: (m, d) => ctx.log.warn(`[${def.id}] ${m}`, d),
      error: (m, d) => ctx.log.error(`[${def.id}] ${m}`, d),
    },
    input: ctx.input,
    core: createCoreAccess(createRepository(ctx)),
    secrets: createAddonSecrets(ctx, def.id),
    site: { origin: siteOrigin(ctx) },
    access,
  };
  if (token) base.token = token;
  if (ctx.http) base.http = ctx.http;
  if (ctx.request) base.request = ctx.request;
  if (ctx.user) base.user = { id: ctx.user.id, role: ctx.user.role };
  return base;
}
