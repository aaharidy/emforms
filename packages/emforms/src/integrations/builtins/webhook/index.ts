/**
 * Webhooks (Free): any https URL, signed with Standard Webhooks headers
 *
 * `webhookPreset()` also builds the Zapier, Make and n8n presets (same delivery, their own setup guide and host rule).
 */

/**
 * Internal Dependencies
 */
import { defineIntegration, type IntegrationDef, type IntegrationSetup, type SecretFieldDef } from '@emforms/sdk';
import { sendAction } from './actions/send';
import { WEBHOOK_TIMEOUT_MS } from './client';
import { SECRET_PREFIX } from './sign';
import { testWebhook } from './test-send';
import { checkWebhookUrl, type HostRule } from './verify';

export { webhookPayload, type WebhookPayload } from './payload';
export { newSigningSecret, signWebhook, verifyWebhook } from './sign';
export { TEST_TIMEOUT_MS, testWebhook } from './test-send';
export { checkWebhookUrl, type HostRule } from './verify';

/** What differs between webhook-style presets. */
export interface WebhookPresetInput {
  /** Integration id, e.g. `core/zapier`. */
  id: string;
  /** Label. */
  label: string;
  /** Icon name. */
  icon: string;
  /** Catalog line. */
  summary: string;
  /** URL field. */
  field: SecretFieldDef;
  /** Setup guide. */
  setup?: IntegrationSetup;
  /** Host rule (Zapier, Make). */
  hostRule?: HostRule;
}

/** Builds one webhook-style integration. Verify makes no request (0 subrequests). */
export function webhookPreset(input: WebhookPresetInput): IntegrationDef {
  return defineIntegration({
    id: input.id,
    label: input.label,
    icon: input.icon,
    category: 'automation',
    summary: input.summary,
    auth: {
      type: 'url',
      field: input.field,
      signing: {
        label: 'Signing secret',
        prefix: SECRET_PREFIX,
        bytes: 24,
        help: 'Requests carry Standard Webhooks headers (webhook-id, webhook-timestamp, webhook-signature). Check the signature with this secret.',
      },
    },
    hosts: [],
    ...(input.setup ? { setup: input.setup } : {}),
    /** Checks the URL locally; the account label is its host. */
    verify: async (conn) => checkWebhookUrl(conn.secrets.url, input.hostRule),
    /** Posts one signed sample and reports the answer. */
    test: (conn, io) => testWebhook(conn, io, input.hostRule),
    actions: { send: sendAction },
    timeoutMs: WEBHOOK_TIMEOUT_MS,
  });
}

/** Generic webhooks. */
export const webhookIntegration = webhookPreset({
  id: 'core/webhook',
  label: 'Webhooks',
  icon: 'webhooks-logo',
  summary: 'Webhook URL',
  field: {
    kind: 'secret',
    label: 'Webhook URL',
    help: 'Must start with https://. Private network addresses (like 192.168.x.x) are refused.',
    placeholder: 'https://hooks.example.test/emforms',
  },
});
