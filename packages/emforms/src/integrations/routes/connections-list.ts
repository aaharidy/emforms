/**
 * Connections List Route
 *
 * Private GET `integrations/connections` (EDITOR+): connections with status and the forms that use them. Editors get no secret hints.
 */

/**
 * EmDash / Astro Dependencies
 */
import type { PluginRoute, RouteContext } from 'emdash';

/**
 * Internal Dependencies
 */
import type { ConnectionView } from '@emforms/sdk';
import { listConnectionViews } from '@/integrations/connections/service';
import { usageMap } from '@/integrations/connections/views';
import { failRoute } from '@/routes/errors';
import { integrationDeps, ROLE, requireRole } from './context';

/** Builds the route. */
export function listConnectionsRoute(activeIds: string[]): PluginRoute {
  /** Lists connections. DB: 1 + 1 per 100 forms. */
  async function listConnectionsHandler(ctx: RouteContext<unknown>): Promise<{ connections: ConnectionView[] }> {
    try {
      requireRole(ctx, ROLE.editor);
      const d = integrationDeps(ctx, activeIds);
      const usage = usageMap(await d.repo.forms.listAll());
      return { connections: await listConnectionViews(d.ports, usage, d.isAdmin) };
    } catch (error) {
      return failRoute(ctx.log, 'integrations/connections', error);
    }
  }
  return { permission: 'plugins:read', methods: ['GET'], handler: listConnectionsHandler as never };
}
