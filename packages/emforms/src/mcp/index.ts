/**
 * MCP Barrel (ARCHITECTURE §8.1)
 *
 * Core tools + their private routes. Add-on tools (`defineAddon({ mcpTools })`) are merged by `plugin/mcp.ts`.
 */

/**
 * EmDash / Astro Dependencies
 */
import type { PluginRoute } from 'emdash';

/**
 * Internal Dependencies
 */
import type { McpRouteEnv } from './route';
import { entryToolRoutes } from './tools/entries';
import { formToolRoutes } from './tools/forms';

export { ADMIN_SETTINGS_KEY, mayViewEntries } from './access';
export { formatPath, ValidationFailedError } from './errors';
export { MCP_ANSWER_CHARS, MCP_PAGE_MAX, type McpToolName, ROUTE_INPUTS, TOOL_INPUTS } from './inputs';
export type { McpRouteEnv } from './route';
export { slugify } from './tools/forms';
export { coreToolTable, type McpToolEntry } from './tools/table';
export { MASKED } from './views';

/** Every core MCP route (`mcp/<tool>`). */
export function mcpRoutes(env: McpRouteEnv): Record<string, PluginRoute> {
  return { ...formToolRoutes(env), ...entryToolRoutes(env) };
}
