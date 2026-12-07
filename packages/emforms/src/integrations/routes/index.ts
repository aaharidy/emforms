/**
 * Integration Routes
 *
 * Mounted by `plugin/routes.ts`. Private routes need `X-EmDash-Request: 1` (the admin's `apiFetch` sends it).
 * `oauth/return` is the only public one (browser redirects cannot add headers, D31).
 */

/**
 * EmDash / Astro Dependencies
 */
import type { PluginRoute } from 'emdash';

/**
 * Internal Dependencies
 */
import { catalogRoute } from './catalog';
import { createConnectionRoute } from './connections-create';
import { deleteConnectionRoute } from './connections-delete';
import { listConnectionsRoute } from './connections-list';
import { updateConnectionRoute } from './connections-update';
import { verifyConnectionRoute } from './connections-verify';
import { oauthClaimRoute } from './oauth-claim';
import { oauthReturnRoute } from './oauth-return';
import { oauthStartRoute } from './oauth-start';
import { resourcesRoute } from './resources';
import { targetFieldsRoute } from './target-fields';
import { testSendRoute } from './test-send';
import { dismissVaultNoticeRoute } from './vault-dismiss';
import { rotateVaultRoute } from './vault-rotate';
import { vaultStatusRoute } from './vault-status';

/** Every integration route, by route name. */
export function integrationRoutes(activeIds: string[]): Record<string, PluginRoute> {
  return {
    'integrations/catalog': catalogRoute(activeIds),
    'integrations/connections': listConnectionsRoute(activeIds),
    'integrations/connections/create': createConnectionRoute(activeIds) as PluginRoute,
    'integrations/connections/update': updateConnectionRoute(activeIds) as PluginRoute,
    'integrations/connections/delete': deleteConnectionRoute(activeIds) as PluginRoute,
    'integrations/connections/verify': verifyConnectionRoute(activeIds) as PluginRoute,
    'integrations/test': testSendRoute(activeIds) as PluginRoute,
    'integrations/resources': resourcesRoute(activeIds) as PluginRoute,
    'integrations/target-fields': targetFieldsRoute(activeIds) as PluginRoute,
    'integrations/vault': vaultStatusRoute(activeIds),
    'integrations/vault/rotate': rotateVaultRoute(activeIds) as PluginRoute,
    'integrations/vault/dismiss': dismissVaultNoticeRoute(activeIds) as PluginRoute,
    'oauth/start': oauthStartRoute(activeIds) as PluginRoute,
    'oauth/return': oauthReturnRoute(activeIds),
    'oauth/claim': oauthClaimRoute(activeIds) as PluginRoute,
  };
}
