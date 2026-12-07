/**
 * MCP Route Builder
 *
 * Every MCP tool points to one private JSON POST route `mcp/<tool>` with a permission (EmDash refuses anything else).
 * The handler gets the parsed input, the engine deps and the active add-ons; errors go through the one mapper.
 */

/**
 * EmDash / Astro Dependencies
 */
import type { PluginRoute, RouteContext } from 'emdash';

/**
 * External Dependencies
 */
import type { z } from 'zod';

/**
 * Internal Dependencies
 */
import type { AddonDefinition } from '@emforms/sdk';
import type { EngineDeps } from '@/engine/deps';
import type { ResolvedEmformsOptions } from '@/options';
import { enginePorts } from '@/plugin/ports';
import { boundAddon } from '@/registry';
import { failRoute } from '@/routes/errors';
import { requireRole } from './access';

/** What a tool handler gets. */
export interface McpCall<I> {
  /** Parsed input. */
  input: I;
  /** Route ctx. */
  ctx: RouteContext<I>;
  /** Engine deps of this request. */
  deps: EngineDeps;
  /** Active add-ons (for add-on field types). */
  addons: AddonDefinition[];
}

/** Boot-time facts every MCP route needs. */
export interface McpRouteEnv {
  /** Plugin options. */
  options: ResolvedEmformsOptions;
  /** Active add-on ids. */
  activeIds: string[];
}

/** One tool's route spec. */
export interface McpRouteSpec<S extends z.ZodType> {
  /** Route name (`mcp/<tool>`) for logs. */
  name: string;
  /** Route input. */
  input: S;
  /** EmDash permission. */
  permission: 'plugins:read' | 'plugins:manage';
  /** Lowest role level (EDITOR 40, ADMIN 50). */
  role: number;
  /** The tool. */
  run(call: McpCall<z.output<S>>): Promise<unknown>;
}

/** Builds a private JSON POST route for one tool. */
export function mcpRoute<S extends z.ZodType>(env: McpRouteEnv, spec: McpRouteSpec<S>): PluginRoute {
  /** Checks the role, builds deps, runs the tool. */
  async function mcpHandler(ctx: RouteContext<z.output<S>>): Promise<unknown> {
    try {
      requireRole(ctx as RouteContext<unknown>, spec.role);
      const { deps } = await enginePorts(ctx, env.options, env.activeIds);
      const addons = env.activeIds.map((id) => boundAddon(id)).filter((a) => a !== undefined);
      return await spec.run({ input: ctx.input, ctx, deps, addons });
    } catch (error) {
      return failRoute(ctx.log, spec.name, error);
    }
  }
  return {
    permission: spec.permission,
    methods: ['POST'],
    request: { body: 'json', maxBytes: 512 * 1024 },
    input: spec.input,
    handler: mcpHandler,
  } as unknown as PluginRoute;
}
