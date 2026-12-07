/**
 * OAuth Start Route
 *
 * Private POST `oauth/start` (ADMIN): nonce + PKCE in KV, signed state; the page then does `location.assign(authorizeUrl)`.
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
import { startOAuth } from '@/integrations/oauth/flow';
import { failRoute } from '@/routes/errors';
import { integrationDeps, ROLE, requireRole, siteOrigin } from './context';

/** JSON input. */
export const oauthStartInput = z.object({
  integration: z.string().min(3).max(64),
  label: z.string().max(80).default(''),
});

/** Validated input. */
export type OAuthStartInput = z.infer<typeof oauthStartInput>;

/** Builds the route. */
export function oauthStartRoute(activeIds: string[]): PluginRoute<OAuthStartInput> {
  /** Starts a flow. DB: 1 + vault. */
  async function oauthStartHandler(ctx: RouteContext<OAuthStartInput>): Promise<{ authorizeUrl: string }> {
    try {
      requireRole(ctx, ROLE.admin);
      const d = integrationDeps(ctx, activeIds);
      return await startOAuth(d.ports, d.kv, { ...ctx.input, userId: d.userId, origin: siteOrigin(ctx) });
    } catch (error) {
      return failRoute(ctx.log, 'oauth/start', error);
    }
  }
  return {
    permission: 'plugins:manage',
    methods: ['POST'],
    request: { body: 'json', maxBytes: 1024 },
    input: oauthStartInput,
    handler: oauthStartHandler,
  } as PluginRoute<OAuthStartInput>;
}
