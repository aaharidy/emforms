/**
 * OAuth Claim Route
 *
 * Private POST `oauth/claim` (ADMIN): the admin who started the flow swaps the parked code; anyone else gets `OAUTH_USER_MISMATCH`.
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
import type { ConnectionView } from '@emforms/sdk';
import { claimOAuth } from '@/integrations/oauth/flow';
import { failRoute } from '@/routes/errors';
import { integrationDeps, ROLE, requireRole, siteOrigin } from './context';

/** JSON input. */
export const oauthClaimInput = z.object({ ref: z.string().regex(/^[A-Za-z0-9_-]{8,64}$/) });

/** Validated input. */
export type OAuthClaimInput = z.infer<typeof oauthClaimInput>;

/** Builds the route. */
export function oauthClaimRoute(activeIds: string[]): PluginRoute<OAuthClaimInput> {
  /** Claims a parked code. DB: 3 + vault + the exchange. */
  async function oauthClaimHandler(ctx: RouteContext<OAuthClaimInput>): Promise<{ connection: ConnectionView }> {
    try {
      requireRole(ctx, ROLE.admin);
      const d = integrationDeps(ctx, activeIds);
      return await claimOAuth(d.ports, d.kv, { ref: ctx.input.ref, userId: d.userId, origin: siteOrigin(ctx) });
    } catch (error) {
      return failRoute(ctx.log, 'oauth/claim', error);
    }
  }
  return {
    permission: 'plugins:manage',
    methods: ['POST'],
    request: { body: 'json', maxBytes: 1024 },
    input: oauthClaimInput,
    handler: oauthClaimHandler,
  } as PluginRoute<OAuthClaimInput>;
}
