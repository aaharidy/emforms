/**
 * Connection Update Route
 *
 * Private POST `integrations/connections/update` (ADMIN): rename, or replace secrets (re-enter after a vault reset). Allowed on a lapsed licence.
 */

/**
 * EmDash / Astro Dependencies
 */
import type { PluginRoute, RouteContext } from 'emdash';

/**
 * External Dependencies
 */
import { z } from 'zod';

/**
 * Internal Dependencies
 */
import type { CreateConnectionView } from '@emforms/sdk';
import { updateConnection } from '@/integrations/connections/service';
import { failRoute } from '@/routes/errors';
import { fieldValues } from './connections-create';
import { integrationDeps, ROLE, requireRole } from './context';

/** JSON input. */
export const updateConnectionInput = z.object({
  id: z.string().regex(/^con_[0-9A-Z]{26}$/),
  label: z.string().max(80).optional(),
  secrets: fieldValues.optional(),
  config: fieldValues.optional(),
});

/** Validated input. */
export type UpdateConnectionRouteInput = z.infer<typeof updateConnectionInput>;

/** Builds the route. */
export function updateConnectionRoute(activeIds: string[]): PluginRoute<UpdateConnectionRouteInput> {
  /** Updates a connection. DB: 2 (+ vault and verify when secrets change). */
  async function updateConnectionHandler(ctx: RouteContext<UpdateConnectionRouteInput>): Promise<CreateConnectionView> {
    try {
      requireRole(ctx, ROLE.admin);
      return await updateConnection(integrationDeps(ctx, activeIds).ports, ctx.input);
    } catch (error) {
      return failRoute(ctx.log, 'integrations/connections/update', error);
    }
  }
  return {
    permission: 'plugins:manage',
    methods: ['POST'],
    request: { body: 'json', maxBytes: 32_768 },
    input: updateConnectionInput,
    handler: updateConnectionHandler,
  } as PluginRoute<UpdateConnectionRouteInput>;
}
