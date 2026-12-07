/**
 * Plugin Builder
 *
 * Pure and synchronous: no storage, no network. Merges the add-on registry into one `definePlugin({...})`.
 */

/**
 * EmDash / Astro Dependencies
 */
import { definePlugin, type ResolvedPlugin } from 'emdash';

/**
 * Internal Dependencies
 */
import { countIndexes } from '@emforms/schema';
import { listAddons } from '@emforms/sdk';
import { VAULT_SETTINGS } from '@/integrations';
import { vaultSealerFor } from '@/integrations/vault';
import { parseOptions } from '@/options';
import { mergeAddons, setSecretSealer } from '@/registry';
import { coreStorage } from '@/storage';
import { coreHooks } from './hooks';
import { coreMcpTools } from './mcp';
import { ADMIN_PAGES, ADMIN_WIDGETS, PLUGIN_ID, PLUGIN_VERSION, PORTABLE_TEXT_BLOCK } from './meta';
import { buildRoutes } from './routes';
import { CORE_SETTINGS } from './settings';

/** Builds the core plugin from options and every add-on registered before this call. */
export function buildPlugin(rawOptions: unknown): ResolvedPlugin {
  const options = parseOptions(rawOptions);
  const storage = coreStorage();
  const merged = mergeAddons(listAddons(), countIndexes(storage));
  setSecretSealer(vaultSealerFor);
  const routes = buildRoutes(merged, options);
  return definePlugin({
    id: PLUGIN_ID,
    version: PLUGIN_VERSION,
    capabilities: ['network:request', 'email:send', 'redirects:write'],
    // Webhook URLs are runtime data, so hosts must be "*"; ctx.http still applies the SSRF guard.
    allowedHosts: ['*', ...merged.allowedHosts],
    storage: { ...storage, ...merged.storage },
    hooks: coreHooks(options, merged) as never,
    routes,
    mcp: { tools: coreMcpTools(merged, routes) as never },
    admin: {
      entry: 'emforms/admin',
      pages: ADMIN_PAGES,
      widgets: ADMIN_WIDGETS,
      settingsSchema: { ...CORE_SETTINGS, ...VAULT_SETTINGS, ...merged.settings } as never,
      portableTextBlocks: [PORTABLE_TEXT_BLOCK],
    },
  });
}
