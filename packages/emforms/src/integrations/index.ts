/**
 * Integrations Barrel (ARCHITECTURE §9.5)
 *
 * Framework (catalog, connections, vault, runner, rate limits, test send, OAuth routes) + the Free integrations.
 * Pro and third parties add modules through `defineAddon({ integrations, fieldMappers })`.
 */

export { CORE_INTEGRATIONS } from './builtins';
export { integrationRoutes } from './routes';
export { createIntegrationRunner, integrationRunnerFor, runnerPorts } from './runner';
export { sweepIntegrationKeys } from './sweep';
export { resetVaultCache, VAULT_SETTINGS } from './vault';
