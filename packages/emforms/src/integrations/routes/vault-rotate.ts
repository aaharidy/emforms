/**
 * Vault Rotate Route
 *
 * Private POST `integrations/vault/rotate` (ADMIN): one rotation step (20 connections or add-on secrets). The page
 * calls it until `finished`.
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
import type { RotateStepView } from '@emforms/sdk';
import { addonSecretItems, rotateStep } from '@/integrations/vault';
import { failRoute } from '@/routes/errors';
import { createKeyRing } from '@/security';
import { createSecretStore } from '@/storage';
import { integrationDeps, ROLE, requireRole } from './context';

/** JSON input (empty). */
export const emptyInput = z.object({}).strict();

/** Builds the route. */
export function rotateVaultRoute(activeIds: string[]): PluginRoute<Record<string, never>> {
  /** Runs one step. DB: about 9 + 2 per connection or add-on secret. */
  async function rotateVaultHandler(ctx: RouteContext<Record<string, never>>): Promise<RotateStepView> {
    try {
      requireRole(ctx, ROLE.admin);
      const d = integrationDeps(ctx, activeIds);
      const items = addonSecretItems(ctx.kv, createKeyRing(createSecretStore(ctx)));
      return await rotateStep(d.backend, d.ports.connections, d.ports.log, d.ports.now(), items);
    } catch (error) {
      return failRoute(ctx.log, 'integrations/vault/rotate', error);
    }
  }
  return {
    permission: 'plugins:manage',
    methods: ['POST'],
    request: { body: 'json', maxBytes: 256 },
    input: emptyInput,
    handler: rotateVaultHandler,
  } as PluginRoute<Record<string, never>>;
}
