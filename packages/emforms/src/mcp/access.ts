/**
 * MCP Access Rules
 *
 * Route permissions gate EDITOR (`plugins:read`) and ADMIN (`plugins:manage`); these add the per-tool rules.
 * Who may view entries comes from Settings → General (`state:settings`, default editors and up).
 */

/**
 * EmDash / Astro Dependencies
 */
import type { KVAccess, RouteContext } from 'emdash';

/**
 * Internal Dependencies
 */
import { ForbiddenRoleError } from '@/engine/errors';

/** EmDash role levels. */
export const ROLE = { editor: 40, admin: 50 } as const;

/** KV doc of the admin's site-wide settings. */
export const ADMIN_SETTINGS_KEY = 'state:settings';

/** Fails unless the caller has at least `role`. */
export function requireRole(ctx: RouteContext<unknown>, role: number): void {
  if ((ctx.user?.role ?? 0) < role) throw new ForbiddenRoleError('Your role cannot do this. Ask a site admin.');
}

/** True when the caller may view entry answers. DB: 1. */
export async function mayViewEntries(kv: KVAccess, role: number): Promise<boolean> {
  const doc = await kv.get<{ general?: { entriesRole?: unknown } }>(ADMIN_SETTINGS_KEY);
  const needed = doc?.general?.entriesRole === 'admin' ? ROLE.admin : ROLE.editor;
  return role >= needed;
}
