/**
 * Add-on Merge
 *
 * At `createPlugin()` every add-on is already registered (EmDash imports all entries first). Merges their
 * collections, routes, settings and hosts into the core plugin. Mismatched API or a blown index budget skips the add-on.
 */

/**
 * EmDash / Astro Dependencies
 */
import type { PluginRoute } from 'emdash';

/**
 * Internal Dependencies
 */
import { countIndexes, INDEX_BUDGET } from '@emforms/schema';
import { type AddonCron, type AddonDefinition, type AddonSettingField, isApiCompatible } from '@emforms/sdk';
import type { StorageDeclaration } from '@/storage';
import { addonCollection, addonSettingKey, type RouteCtx } from './context';
import { runAddonRoute } from './dispatch';

/** Why an add-on was skipped. */
export interface SkippedAddon {
  /** Add-on id. */
  id: string;
  /** Stable reason code. */
  code: 'ADDON_API_MISMATCH' | 'INDEX_BUDGET_EXCEEDED';
}

/** Everything merged from the registry. */
export interface MergedAddons {
  /** Add-ons that passed the checks. */
  active: AddonDefinition[];
  /** Add-ons that were skipped. */
  skipped: SkippedAddon[];
  /** Add-on collections (`<id>_<name>`). */
  storage: Record<string, StorageDeclaration>;
  /** Add-on routes (`<id>/<name>`). */
  routes: Record<string, PluginRoute>;
  /** Add-on settings (`<id>.<key>`). */
  settings: Record<string, AddonSettingField>;
  /** Extra allowed hosts. */
  allowedHosts: string[];
  /** Add-on cron tasks by core task name (`<id>__<task>`). */
  cron: Record<string, { addon: AddonDefinition; task: AddonCron }>;
}

/** Add-on definitions bound at `createPlugin`, so routes and hooks always run the same module copy. */
const bound = new Map<string, AddonDefinition>();

/** The definition merged at `createPlugin` (a second copy of an add-on package may register later). */
export function boundAddon(id: string): AddonDefinition | undefined {
  return bound.get(id);
}

/** Merges add-ons into the core declaration; `coreIndexes` = indexes the core already uses. */
export function mergeAddons(addons: AddonDefinition[], coreIndexes: number): MergedAddons {
  const out: MergedAddons = {
    active: [],
    skipped: [],
    storage: {},
    routes: {},
    settings: {},
    allowedHosts: [],
    cron: {},
  };
  let used = coreIndexes;
  for (const def of addons) {
    if (!isApiCompatible(def.apiVersion)) {
      out.skipped.push({ id: def.id, code: 'ADDON_API_MISMATCH' });
      continue;
    }
    const indexes = countIndexes(def.storage ?? {});
    if (used + indexes > INDEX_BUDGET) {
      out.skipped.push({ id: def.id, code: 'INDEX_BUDGET_EXCEEDED' });
      continue;
    }
    used += indexes;
    out.active.push(def);
    bound.set(def.id, def);
    for (const [name, spec] of Object.entries(def.storage ?? {})) out.storage[addonCollection(def.id, name)] = spec;
    for (const [key, field] of Object.entries(def.settings ?? {})) out.settings[addonSettingKey(def.id, key)] = field;
    out.allowedHosts.push(...(def.hosts ?? []));
    for (const [name, task] of Object.entries(def.cron ?? {})) {
      if (/^[A-Za-z0-9_-]+$/.test(name)) out.cron[`${def.id}__${name}`] = { addon: def, task };
    }
    for (const [name, route] of Object.entries(def.routes ?? {})) {
      out.routes[`${def.id}/${name}`] = {
        ...(route.public ? { public: true } : { permission: route.permission ?? 'plugins:manage' }),
        ...(route.methods ? { methods: route.methods } : {}),
        ...(route.request ? { request: route.request } : {}),
        ...(route.response ? { response: route.response } : {}),
        ...(route.input ? { input: route.input } : {}),
        /** Runs the add-on route through the gate. */
        handler: (ctx: unknown) => runAddonRoute(def, route, ctx as RouteCtx),
      } as PluginRoute;
    }
  }
  return out;
}
