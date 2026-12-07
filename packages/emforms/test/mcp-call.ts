/**
 * MCP Tool Calls for Integration Tests
 *
 * Mirrors EmDash's MCP server for one plugin tool: role gate on the route permission (EDITOR = plugins:read,
 * ADMIN = plugins:manage), input check with the tool's Zod schema (as the MCP SDK does), then the runtime's own
 * `handlePluginMcpTool` dispatch.
 */

/**
 * EmDash / Astro Dependencies
 */
import { waitForDeferredTasks } from 'emdash/internal/plugin-test-runtime';

/**
 * Internal Dependencies
 */
import { ORIGIN, type TestSite } from './harness';

/** Test callers by role level. */
export const MCP_USERS = {
  admin: {
    id: 'usr_admin',
    email: 'admin@example.test',
    name: 'Ada Admin',
    role: 50,
    createdAt: '2026-01-01T00:00:00Z',
  },
  editor: {
    id: 'usr_editor',
    email: 'editor@example.test',
    name: 'Eli Editor',
    role: 40,
    createdAt: '2026-01-01T00:00:00Z',
  },
  author: {
    id: 'usr_author',
    email: 'author@example.test',
    name: 'Ari Author',
    role: 30,
    createdAt: '2026-01-01T00:00:00Z',
  },
} as const;

/** Result of one tool call. */
export type ToolResult<T> = { ok: true; data: T } | { ok: false; code: string; message: string };

/** Minimum role per EmDash permission. */
const PERMISSION_ROLE: Record<string, number> = { 'plugins:read': 40, 'plugins:manage': 50 };

/** Calls `emforms__<tool>` as `user`. */
export async function callTool<T = Record<string, unknown>>(
  site: TestSite,
  tool: string,
  input: unknown,
  user: keyof typeof MCP_USERS = 'admin',
): Promise<ToolResult<T>> {
  const runtime = site.runtime as unknown as {
    getPluginMcpTools(id: string): Promise<
      Array<{
        name: string;
        route: string;
        permission: string;
        inputSchema: { safeParse(v: unknown): { success: boolean; error?: { message: string } } };
      }>
    >;
    handlePluginMcpTool(
      ...args: unknown[]
    ): Promise<{ success: boolean; data?: unknown; error?: { code: string; message: string } }>;
  };
  const def = (await runtime.getPluginMcpTools('emforms')).find((t) => t.name === tool);
  if (!def) return { ok: false, code: 'UNKNOWN_TOOL', message: tool };
  const caller = MCP_USERS[user];
  if (caller.role < (PERMISSION_ROLE[def.permission] ?? 99)) {
    return { ok: false, code: 'INSUFFICIENT_PERMISSIONS', message: def.permission };
  }
  const parsed = def.inputSchema.safeParse(input);
  if (!parsed.success) return { ok: false, code: 'INVALID_PARAMS', message: parsed.error?.message ?? '' };
  const request = new Request(`${ORIGIN}/_emdash/api/mcp`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-emdash-request': '1' },
  });
  const res = await runtime.handlePluginMcpTool('emforms', tool, def.route, input, caller.id, request, caller);
  await waitForDeferredTasks();
  if (res.success) return { ok: true, data: res.data as T };
  return { ok: false, code: res.error?.code ?? 'UNKNOWN', message: res.error?.message ?? '' };
}
