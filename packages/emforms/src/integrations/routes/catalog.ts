/**
 * Integrations Catalog Route
 *
 * Private GET `integrations/catalog` (EDITOR+): every registered integration as JSON (no functions, no secrets).
 */

/**
 * EmDash / Astro Dependencies
 */
import type { PluginRoute, RouteContext } from 'emdash';

/**
 * Internal Dependencies
 */
import type { IntegrationSummary } from '@emforms/sdk';
import { summarize } from '@/integrations/runner';
import { failRoute } from '@/routes/errors';
import { integrationDeps, ROLE, requireRole } from './context';

/** Builds the route. */
export function catalogRoute(activeIds: string[]): PluginRoute {
  /** Lists the catalog. DB: 0. */
  async function catalogHandler(ctx: RouteContext<unknown>): Promise<{ integrations: IntegrationSummary[] }> {
    try {
      requireRole(ctx, ROLE.editor);
      const { ports } = integrationDeps(ctx, activeIds);
      return { integrations: [...ports.catalog.byId.values()].map(summarize) };
    } catch (error) {
      return failRoute(ctx.log, 'integrations/catalog', error);
    }
  }
  return { permission: 'plugins:read', methods: ['GET'], handler: catalogHandler as never };
}
