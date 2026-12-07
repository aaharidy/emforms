/**
 * Admin Routes Barrel
 *
 * Every private admin route of the core plugin, merged into the route table by `plugin/routes.ts`.
 */

/**
 * EmDash / Astro Dependencies
 */
import type { PluginRoute } from 'emdash';

/**
 * Internal Dependencies
 */
import type { ResolvedEmformsOptions } from '@/options';
import type { MergedAddons } from '@/registry';
import { deliveriesRoutes } from './deliveries';
import { entriesRoutes } from './entries/routes';
import { formsRoutes } from './forms/routes';
import { settingsRoutes } from './settings/routes';
import { configureAdminRoutes } from './shared/define-route';
import { systemAdminRoutes } from './system/admin';

/** Builds every admin route (system/status stays in `plugin/routes.ts`). */
export function adminRoutes(merged: MergedAddons, options: ResolvedEmformsOptions): Record<string, PluginRoute> {
  configureAdminRoutes(
    options,
    merged.active.map((a) => a.id),
  );
  const driver = options.files?.driver ?? null;
  return {
    ...formsRoutes(),
    ...entriesRoutes(),
    ...deliveriesRoutes(),
    ...settingsRoutes(driver),
    ...systemAdminRoutes(merged, driver),
  };
}
