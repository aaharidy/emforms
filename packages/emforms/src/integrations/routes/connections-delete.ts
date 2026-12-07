/**
 * Connection Delete Route
 *
 * Private POST `integrations/connections/delete` (ADMIN). Forms that used it stop sending to it.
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
import { deleteConnection } from '@/integrations/connections/service';
import { failRoute } from '@/routes/errors';
import { integrationDeps, ROLE, requireRole } from './context';

/** JSON input. */
export const connectionIdInput = z.object({ id: z.string().regex(/^con_[0-9A-Z]{26}$/) });

/** Validated input. */
export type ConnectionIdInput = z.infer<typeof connectionIdInput>;

/** Builds the route. */
export function deleteConnectionRoute(activeIds: string[]): PluginRoute<ConnectionIdInput> {
  /** Deletes one connection. DB: 1. */
  async function deleteConnectionHandler(ctx: RouteContext<ConnectionIdInput>): Promise<{ deleted: boolean }> {
    try {
      requireRole(ctx, ROLE.admin);
      return await deleteConnection(integrationDeps(ctx, activeIds).ports, ctx.input.id);
    } catch (error) {
      return failRoute(ctx.log, 'integrations/connections/delete', error);
    }
  }
  return {
    permission: 'plugins:manage',
    methods: ['POST'],
    request: { body: 'json', maxBytes: 1024 },
    input: connectionIdInput,
    handler: deleteConnectionHandler,
  } as PluginRoute<ConnectionIdInput>;
}
