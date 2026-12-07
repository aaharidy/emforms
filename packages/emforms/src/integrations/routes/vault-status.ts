/**
 * Vault Status Route
 *
 * Private GET `integrations/vault` (ADMIN): key health, reconnect count, rotation progress.
 */

/**
 * EmDash / Astro Dependencies
 */
import type { PluginRoute, RouteContext } from 'emdash';

/**
 * Internal Dependencies
 */
import type { VaultStatusView } from '@emforms/sdk';
import { vaultStatus } from '@/integrations/connections/vault-status';
import { failRoute } from '@/routes/errors';
import { integrationDeps, ROLE, requireRole } from './context';

/** Builds the route. */
export function vaultStatusRoute(activeIds: string[]): PluginRoute {
  /** Reports vault health. DB: about 7. */
  async function vaultStatusHandler(ctx: RouteContext<unknown>): Promise<VaultStatusView> {
    try {
      requireRole(ctx, ROLE.admin);
      const d = integrationDeps(ctx, activeIds);
      return await vaultStatus(d.backend, d.ports.connections, d.ports.log, d.ports.now());
    } catch (error) {
      return failRoute(ctx.log, 'integrations/vault', error);
    }
  }
  return { permission: 'plugins:manage', methods: ['GET'], handler: vaultStatusHandler as never };
}
