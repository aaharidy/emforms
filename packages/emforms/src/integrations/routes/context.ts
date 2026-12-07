/**
 * Integration Route Context
 *
 * Turns a route ctx into what the integration services need, checks roles, and finds the site's public origin.
 */

/**
 * EmDash / Astro Dependencies
 */
import type { KVAccess, RouteContext } from 'emdash';

/**
 * Internal Dependencies
 */
import { getAddon } from '@emforms/sdk';
import { ForbiddenRoleError } from '@/engine/errors';
import type { FormsRepository } from '@/engine/ports';
import { type RunnerPorts, runnerPorts } from '@/integrations/runner';
import { createVaultBackend, type VaultBackend } from '@/integrations/vault';
import { createMeter, createRepository, type QueryMeter } from '@/storage';

/** EmDash role levels. */
export const ROLE = { editor: 40, admin: 50 } as const;

/** What an integration route handler gets. */
export interface IntegrationRouteDeps {
  /** Runner ports (catalog, connections, vault, http). */
  ports: RunnerPorts;
  /** Core repository (forms, entries). */
  repo: FormsRepository;
  /** Raw KV (OAuth single-use records). */
  kv: KVAccess;
  /** Vault backend. */
  backend: VaultBackend;
  /** Caller is an admin. */
  isAdmin: boolean;
  /** Caller id ('' on public routes). */
  userId: string;
  /** Queries so far. */
  meter: QueryMeter;
}

/** Fails unless the caller has at least `role`. */
export function requireRole(ctx: RouteContext<unknown>, role: number): void {
  if ((ctx.user?.role ?? 0) < role) throw new ForbiddenRoleError('Your role cannot do this.');
}

/** Builds the deps for one request. */
export function integrationDeps(ctx: RouteContext<unknown>, activeIds: string[]): IntegrationRouteDeps {
  const addons = activeIds.map((id) => getAddon(id)).filter((a) => a !== undefined);
  const meter = createMeter();
  return {
    ports: runnerPorts(ctx, addons, meter),
    repo: createRepository(ctx, meter),
    kv: ctx.kv,
    backend: createVaultBackend(ctx.settings, ctx.kv),
    isAdmin: (ctx.user?.role ?? 0) >= ROLE.admin,
    userId: ctx.user?.id ?? '',
    meter,
  };
}

/** Public origin: `siteUrl` when set (required behind a proxy), else the request origin. */
export function siteOrigin(ctx: RouteContext<unknown>): string {
  try {
    if (ctx.site?.url) return new URL(ctx.site.url).origin;
  } catch {
    // falls back to the request
  }
  return new URL(ctx.request.url).origin;
}
