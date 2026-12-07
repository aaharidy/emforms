/**
 * Admin Route Builder
 *
 * Every private admin route: permission, role check, engine ports, admin repository and error mapping in one place.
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
import type { EngineDeps } from '@/engine/deps';
import { parseOptions, type ResolvedEmformsOptions } from '@/options';
import { enginePorts } from '@/plugin/ports';
import { mapErrors } from './errors';
import { createAdminRepository } from './repo';
import type { AdminRepository } from './repo-types';
import { type AdminAction, requireAction } from './roles';
import { type AdminSettings, loadSettings } from './settings';

/** Plugin options and active add-on ids, set once by `adminRoutes()` at `createPlugin`. */
const runtime: { options: ResolvedEmformsOptions; activeIds: string[] } = { options: parseOptions({}), activeIds: [] };

/** Records the plugin options for the admin routes (called by `adminRoutes()`). */
export function configureAdminRoutes(options: ResolvedEmformsOptions, activeIds: string[]): void {
  runtime.options = options;
  runtime.activeIds = activeIds;
}

/** Plugin options the routes were built with. */
export function adminOptions(): ResolvedEmformsOptions {
  return runtime.options;
}

/** Ids of the add-ons that passed the merge (admin routes that run add-on code look them up). */
export function adminAddonIds(): readonly string[] {
  return runtime.activeIds;
}

/** What a route body gets. */
export interface AdminRouteArgs<I> {
  /** Validated input. */
  input: I;
  /** Admin repository (engine repository + admin extras). */
  repo: AdminRepository;
  /** Engine dependencies for engine use cases. */
  deps: EngineDeps;
  /** Site settings (admin doc). */
  settings: AdminSettings;
  /** Request time. */
  now: Date;
  /** Raw EmDash context (user, email, log). */
  ctx: RouteContext<I>;
}

/** Options of one admin route. */
export interface AdminRouteOptions<I> {
  /** GET reads the query string; POST reads JSON. */
  method: 'GET' | 'POST';
  /** Zod input. */
  input: z.ZodType<I>;
  /** Action the caller must be allowed to do. */
  action: AdminAction;
  /** ADMIN-only at the EmDash permission layer too. */
  manage?: boolean;
  /** The body returns a `pluginResponse()` (file downloads). */
  raw?: boolean;
  /** Route body. */
  run(args: AdminRouteArgs<I>): Promise<unknown>;
}

/** Builds one private admin route. */
export function defineAdminRoute<I>(opts: AdminRouteOptions<I>): PluginRoute<I> {
  return {
    permission: opts.manage ? 'plugins:manage' : 'plugins:read',
    methods: [opts.method],
    ...(opts.method === 'GET' ? { request: { body: 'none' } } : {}),
    ...(opts.raw ? { response: 'raw' } : {}),
    input: opts.input,
    /** Checks the role, then runs the body with the engine ports. */
    handler: (ctx: RouteContext<I>) =>
      mapErrors(async () => {
        const settings = await loadSettings(ctx.kv);
        requireAction(ctx.user, opts.action, settings.general.entriesRole);
        const { deps } = await enginePorts(ctx, runtime.options, runtime.activeIds);
        const repo = createAdminRepository(deps.repo, ctx);
        return opts.run({ input: ctx.input, repo, deps, settings, now: new Date(deps.clock.now()), ctx });
      }, ctx.log),
  } as PluginRoute<I>;
}
