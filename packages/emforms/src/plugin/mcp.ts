/**
 * MCP Tool Table
 *
 * Core tools (`src/mcp`) + add-on tools (`defineAddon({ mcpTools })`, named `<addonId>_<tool>`, pointing to the
 * add-on route `<addonId>/<route>`). EmDash adds the `emforms__` prefix.
 */

/**
 * EmDash / Astro Dependencies
 */
import type { PluginRoute } from 'emdash';

/**
 * Internal Dependencies
 */
import { coreToolTable, type McpToolEntry } from '@/mcp';
import type { MergedAddons } from '@/registry';

export type { McpToolEntry } from '@/mcp';

/** Tool name rule of EmDash. */
const TOOL_NAME = /^[a-zA-Z0-9_-]+$/;

/** Route fields EmDash checks for an MCP target. */
interface RouteShape {
  /** Public route. */
  public?: boolean;
  /** Permission. */
  permission?: string;
  /** Methods. */
  methods?: string[];
  /** Response mode. */
  response?: string;
  /** Request body mode. */
  request?: { body?: string };
}

/** True when EmDash accepts the route as an MCP target (private, POST, JSON in and out). */
function isMcpTarget(r: RouteShape | undefined): boolean {
  if (!r || r.public || !r.permission || r.response === 'raw') return false;
  return (r.methods === undefined || r.methods.includes('POST')) && (r.request?.body ?? 'json') === 'json';
}

/** Core tools plus the tools of active add-ons whose route exists and is private. */
export function coreMcpTools(
  merged?: MergedAddons,
  routes: Record<string, PluginRoute> = {},
): Record<string, McpToolEntry> {
  const out: Record<string, McpToolEntry> = { ...coreToolTable() };
  for (const addon of merged?.active ?? []) {
    for (const [name, tool] of Object.entries(addon.mcpTools ?? {})) {
      const id = `${addon.id}_${name}`;
      const route = `${addon.id}/${tool.route}`;
      if (!TOOL_NAME.test(id) || !isMcpTarget(routes[route] as RouteShape | undefined) || out[id]) continue;
      out[id] = {
        description: tool.description,
        route,
        input: tool.input,
        ...(tool.destructive ? { destructive: true } : {}),
      };
    }
  }
  return out;
}
