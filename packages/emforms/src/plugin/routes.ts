/**
 * Route Table
 *
 * THE only place routes are registered: core routes + merged add-on routes (`<addonId>/<name>`).
 * Public routes: render, token, submit, upload, events (fixed list in v1).
 */

/**
 * EmDash / Astro Dependencies
 */
import type { PluginRoute } from 'emdash';

/**
 * Internal Dependencies
 */
import { importRoutes } from '@/import';
import { integrationRoutes } from '@/integrations';
import { mcpRoutes } from '@/mcp';
import type { ResolvedEmformsOptions } from '@/options';
import type { MergedAddons } from '@/registry';
import { adminRoutes } from '@/routes/admin';
import { statusRoute } from '@/routes/admin/system/status';
import { eventsRoute } from '@/routes/public/events';
import { renderRoute } from '@/routes/public/render';
import { submitRoute } from '@/routes/public/submit';
import { tokenRoute } from '@/routes/public/token';
import { uploadRoute } from '@/routes/public/upload';

/** Builds every route of the core plugin. */
export function buildRoutes(merged: MergedAddons, options: ResolvedEmformsOptions): Record<string, PluginRoute> {
  const ids = merged.active.map((a) => a.id);
  return {
    render: renderRoute(options, merged) as PluginRoute,
    token: tokenRoute(options, ids) as PluginRoute,
    submit: submitRoute(options, ids),
    upload: uploadRoute(options, ids) as PluginRoute,
    events: eventsRoute(options, ids) as PluginRoute,
    'system/status': statusRoute(merged, options),
    ...adminRoutes(merged, options),
    ...integrationRoutes(ids),
    ...mcpRoutes({ options, activeIds: ids }),
    ...importRoutes(options, ids),
    ...merged.routes,
  };
}
