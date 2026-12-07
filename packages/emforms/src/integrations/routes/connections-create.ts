/**
 * Connection Create Route
 *
 * Private POST `integrations/connections/create` (ADMIN): checks with `verify()`, seals the secrets, shows generated secrets once.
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
import { createConnection } from '@/integrations/connections/service';
import { failRoute } from '@/routes/errors';
import { integrationDeps, ROLE, requireRole } from './context';

/** Secret or config values by key. */
export const fieldValues = z.record(z.string().regex(/^[A-Za-z][A-Za-z0-9_]{0,31}$/), z.string().max(4096));

/** JSON input. */
export const createConnectionInput = z.object({
  integration: z.string().min(3).max(64),
  label: z.string().max(80).default(''),
  secrets: fieldValues.default({}),
  config: fieldValues.default({}),
});

/** Validated input. */
export type CreateConnectionRouteInput = z.infer<typeof createConnectionInput>;

/** Builds the route. */
export function createConnectionRoute(activeIds: string[]): PluginRoute<CreateConnectionRouteInput> {
  /** Adds a connection. DB: 1 write + vault (+ 1–5 on its first use). */
  async function createConnectionHandler(ctx: RouteContext<CreateConnectionRouteInput>): Promise<CreateConnectionView> {
    try {
      requireRole(ctx, ROLE.admin);
      return await createConnection(integrationDeps(ctx, activeIds).ports, ctx.input);
    } catch (error) {
      return failRoute(ctx.log, 'integrations/connections/create', error);
    }
  }
  return {
    permission: 'plugins:manage',
    methods: ['POST'],
    request: { body: 'json', maxBytes: 32_768 },
    input: createConnectionInput,
    handler: createConnectionHandler,
  } as PluginRoute<CreateConnectionRouteInput>;
}
