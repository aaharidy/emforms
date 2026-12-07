/**
 * Resources Picker Route
 *
 * Private POST `integrations/resources` (EDITOR): one picker of a connection (audiences, lists, bases, databases),
 * from the module's `resources`, cached 5 minutes. Editors read it only: no forced refresh, no connection marks.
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
import type { ResourceListView } from '@emforms/sdk';
import { listResources } from '@/integrations/connections/pickers';
import { failRoute } from '@/routes/errors';
import { integrationDeps, ROLE, requireRole } from './context';

/** JSON input. */
export const resourcesInput = z.object({
  connectionId: z.string().regex(/^con_[0-9A-Z]{26}$/),
  picker: z.string().regex(/^[A-Za-z][A-Za-z0-9_-]{0,31}$/),
  refresh: z.boolean().optional(),
});

/** Validated input. */
export type ResourcesInput = z.infer<typeof resourcesInput>;

/** Builds the route. */
export function resourcesRoute(activeIds: string[]): PluginRoute<ResourcesInput> {
  /** Lists one picker. DB: 1 (+ vault on a cache miss) + the provider call. */
  async function resourcesHandler(ctx: RouteContext<ResourcesInput>): Promise<ResourceListView> {
    try {
      requireRole(ctx, ROLE.editor);
      const d = integrationDeps(ctx, activeIds);
      const { connectionId, picker, refresh } = ctx.input;
      return await listResources(d.ports, {
        connectionId,
        picker,
        refresh: refresh === true && d.isAdmin,
        readOnly: !d.isAdmin,
      });
    } catch (error) {
      return failRoute(ctx.log, 'integrations/resources', error);
    }
  }
  return {
    permission: 'plugins:read',
    methods: ['POST'],
    request: { body: 'json', maxBytes: 1024 },
    input: resourcesInput,
    handler: resourcesHandler,
  } as PluginRoute<ResourcesInput>;
}
