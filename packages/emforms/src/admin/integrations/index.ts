/**
 * Integrations Admin Barrel
 *
 * `IntegrationsPage` mounts at `/integrations`; `BuilderIntegrations` is the content of the builder's
 * Integrations tab (the admin lane's tab shell renders it with the form's `settings.integrations`).
 */

export { BuilderIntegrations, type BuilderIntegrationsProps } from './builder';
export { IntegrationsPage } from './page';
