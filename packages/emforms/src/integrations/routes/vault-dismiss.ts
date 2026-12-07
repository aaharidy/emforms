/**
 * Vault Notice Dismiss Route
 *
 * Private POST `integrations/vault/dismiss` (ADMIN): hides the one-time "key restored" notice.
 */

/**
 * EmDash / Astro Dependencies
 */
import type { PluginRoute, RouteContext } from 'emdash';

/**
 * Internal Dependencies
 */
import { dismissHealed } from '@/integrations/connections/vault-status';
import { failRoute } from '@/routes/errors';
import { integrationDeps, ROLE, requireRole } from './context';
import { emptyInput } from './vault-rotate';

/** Builds the route. */
export function dismissVaultNoticeRoute(activeIds: string[]): PluginRoute<Record<string, never>> {
  /** Clears the notice. DB: 1. */
  async function dismissVaultNoticeHandler(ctx: RouteContext<Record<string, never>>): Promise<{ ok: true }> {
    try {
      requireRole(ctx, ROLE.admin);
      await dismissHealed(integrationDeps(ctx, activeIds).backend);
      return { ok: true };
    } catch (error) {
      return failRoute(ctx.log, 'integrations/vault/dismiss', error);
    }
  }
  return {
    permission: 'plugins:manage',
    methods: ['POST'],
    request: { body: 'json', maxBytes: 256 },
    input: emptyInput,
    handler: dismissVaultNoticeHandler,
  } as PluginRoute<Record<string, never>>;
}
