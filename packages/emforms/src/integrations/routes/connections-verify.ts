/**
 * Connection Verify Route
 *
 * Private POST `integrations/connections/verify` (ADMIN): "Test connection" runs the module `verify()` and records the result.
 */

/**
 * EmDash / Astro Dependencies
 */
import type { PluginRoute, RouteContext } from 'emdash';

/**
 * Internal Dependencies
 */
import type { CheckView } from '@emforms/sdk';
import { verifyConnection } from '@/integrations/connections/service';
import { failRoute } from '@/routes/errors';
import { type ConnectionIdInput, connectionIdInput } from './connections-delete';
import { integrationDeps, ROLE, requireRole } from './context';

/** Builds the route. */
export function verifyConnectionRoute(activeIds: string[]): PluginRoute<ConnectionIdInput> {
  /** Verifies one connection. DB: 2–3 + vault. */
  async function verifyConnectionHandler(ctx: RouteContext<ConnectionIdInput>): Promise<CheckView> {
    try {
      requireRole(ctx, ROLE.admin);
      return await verifyConnection(integrationDeps(ctx, activeIds).ports, ctx.input.id);
    } catch (error) {
      return failRoute(ctx.log, 'integrations/connections/verify', error);
    }
  }
  return {
    permission: 'plugins:manage',
    methods: ['POST'],
    request: { body: 'json', maxBytes: 1024 },
    input: connectionIdInput,
    handler: verifyConnectionHandler,
  } as PluginRoute<ConnectionIdInput>;
}
