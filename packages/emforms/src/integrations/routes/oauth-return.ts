/**
 * OAuth Return Route
 *
 * Public GET `oauth/return?state&code`: the browser lands here from the provider or broker. Always a relative 303 into the admin. Never reads `ctx.user`.
 */

/**
 * EmDash / Astro Dependencies
 */
import { type PluginRoute, pluginResponse, type RouteContext } from 'emdash';

/**
 * Internal Dependencies
 */
import { OAUTH_ADMIN_PATH, returnOAuth } from '@/integrations/oauth/flow';
import { integrationDeps } from './context';

/** Builds the route. */
export function oauthReturnRoute(activeIds: string[]): PluginRoute {
  /** Checks the state and parks the code. DB: 2–3 + vault. */
  async function oauthReturnHandler(ctx: RouteContext<unknown>): Promise<unknown> {
    let location = `${OAUTH_ADMIN_PATH}?oauth_err=OAUTH_FAILED`;
    try {
      const d = integrationDeps(ctx, activeIds);
      location = await returnOAuth(d.ports, d.kv, new URL(ctx.request.url).searchParams);
    } catch {
      ctx.log.warn('oauth return failed', { code: 'OAUTH_FAILED' });
    }
    return pluginResponse({ status: 303, headers: { location } });
  }
  return {
    public: true,
    methods: ['GET'],
    request: { body: 'none', maxBytes: 8192 },
    response: 'raw',
    handler: oauthReturnHandler as never,
  } as PluginRoute;
}
