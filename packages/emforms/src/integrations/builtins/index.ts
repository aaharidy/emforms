/**
 * Free Integrations
 *
 * Registered by the core through the same `defineIntegration()` calls add-ons use (every seam has a Free user).
 */

/**
 * Internal Dependencies
 */
import type { IntegrationDef } from '@emforms/sdk';
import { makeIntegration } from './make';
import { n8nIntegration } from './n8n';
import { webhookIntegration } from './webhook';
import { zapierIntegration } from './zapier';

/** The four Free integrations, in catalog order. No per-form limits. */
export const CORE_INTEGRATIONS: IntegrationDef[] = [
  webhookIntegration,
  zapierIntegration,
  makeIntegration,
  n8nIntegration,
];
