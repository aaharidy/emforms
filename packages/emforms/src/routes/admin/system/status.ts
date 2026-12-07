/**
 * System Status Route
 *
 * Private GET `system/status`: plugin id, version, add-ons and file-store wiring. Used by the admin shell.
 */

/**
 * EmDash / Astro Dependencies
 */
import type { PluginRoute } from 'emdash';

/**
 * Internal Dependencies
 */
import { getWorkerEnv } from '@/files';
import type { ResolvedEmformsOptions } from '@/options';
import { PLUGIN_ID, PLUGIN_VERSION } from '@/plugin/meta';
import type { MergedAddons } from '@/registry';

/** Response of `system/status`. */
export interface SystemStatus {
  /** Always `emforms`. */
  pluginId: string;
  /** Plugin version. */
  version: string;
  /** Add-ons merged into the core. */
  addons: Array<{ id: string; version: string }>;
  /** Add-ons skipped at boot, with the reason. */
  skipped: Array<{ id: string; code: string }>;
  /** File store driver and, for R2, whether the binding is reachable. */
  files: { driver: string | null; bindingFound: boolean | null };
}

/** Checks the R2 binding through the Workers env loader; null when not R2. */
async function r2BindingFound(options: ResolvedEmformsOptions): Promise<boolean | null> {
  if (options.files?.driver !== 'r2') return null;
  const env = await getWorkerEnv();
  return Boolean(env?.[options.files.binding]);
}

/** Builds the status route for the merged add-on set. DB: 0 queries. */
export function statusRoute(merged: MergedAddons, options: ResolvedEmformsOptions): PluginRoute {
  return {
    permission: 'plugins:read',
    methods: ['GET'],
    /** Reports the boot-time merge result and file wiring. */
    handler: async (): Promise<SystemStatus> => ({
      pluginId: PLUGIN_ID,
      version: PLUGIN_VERSION,
      addons: merged.active.map((a) => ({ id: a.id, version: a.version })),
      skipped: merged.skipped.map((s) => ({ id: s.id, code: s.code })),
      files: { driver: options.files?.driver ?? null, bindingFound: await r2BindingFound(options) },
    }),
  };
}
