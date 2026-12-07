/**
 * Admin Route Test Kit
 *
 * Calls admin route handlers inside a booted test site (real EmDash runtime on SQLite, real engine ports).
 */

/**
 * EmDash / Astro Dependencies
 */
import type { PluginRoute } from 'emdash';

/**
 * Internal Dependencies
 */
import { parseOptions } from '@/options';
import { adminRoutes } from '@/routes/admin';
import type { TestSite } from '../harness';

/** Admin routes built with test options and no add-ons. */
export const ROUTES: Record<string, PluginRoute> = adminRoutes(
  { active: [], skipped: [], storage: {}, routes: {}, settings: {}, allowedHosts: [], cron: {} } as never,
  parseOptions({}),
);

/** Calls one admin route as a user with a role (50 = ADMIN, 40 = EDITOR). */
export function callAdmin<T = unknown>(site: TestSite, name: string, input: unknown, role = 50): Promise<T> {
  return callRoute<T>(site, ROUTES, name, input, role);
}

/** Calls one route of a given route table (e.g. admin routes built with add-ons). */
export function callRoute<T = unknown>(
  site: TestSite,
  routes: Record<string, PluginRoute>,
  name: string,
  input: unknown,
  role = 50,
): Promise<T> {
  const route = routes[name];
  if (!route) throw new Error(`no admin route ${name}`);
  return site
    .run(async (_deps, ctx) => {
      const user = {
        id: 'u_test',
        email: 'admin@example.test',
        name: 'Sam Example',
        role,
        createdAt: '2026-01-01T00:00:00Z',
      };
      try {
        return {
          ok: true,
          value: await route.handler({
            ...ctx,
            input,
            user,
            request: new Request('http://site.example.test'),
          } as never),
        };
      } catch (error) {
        const e = error as { code?: string; status?: number; message?: string; details?: unknown };
        return { ok: false, error: { code: e.code, status: e.status, message: e.message, details: e.details } };
      }
    })
    .then((out) => {
      const r = out as { ok: boolean; value?: T; error?: unknown };
      if (!r.ok) throw Object.assign(new Error('route failed'), r.error);
      return r.value as T;
    });
}
