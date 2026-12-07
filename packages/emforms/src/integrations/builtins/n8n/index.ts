/**
 * n8n (Free): an n8n "Webhook" node (n8n Cloud or self-hosted on a public https address)
 *
 * Same signed delivery as Webhooks. Self-hosted n8n on a private address (192.168.x.x) is refused by design.
 */

/**
 * Internal Dependencies
 */
import { webhookPreset } from '../webhook';

/** n8n preset. */
export const n8nIntegration = webhookPreset({
  id: 'core/n8n',
  label: 'n8n',
  icon: 'graph',
  summary: 'Webhook node URL',
  field: {
    kind: 'secret',
    label: 'Production URL',
    help: 'In n8n, the "Production URL" of the Webhook node (method POST). It must be a public https:// address.',
    helpUrl: 'https://docs.n8n.io/integrations/builtin/core-nodes/n8n-nodes-base.webhook/',
    placeholder: 'https://your-team.app.n8n.cloud/webhook/…',
  },
  setup: {
    steps: [
      'In n8n, add a "Webhook" node, set the HTTP method to POST and activate the workflow.',
      'Copy the Production URL and paste it here.',
      'To check signatures, verify the webhook-signature header with the signing secret in a Code node.',
    ],
    helpUrl: 'https://docs.n8n.io/integrations/builtin/core-nodes/n8n-nodes-base.webhook/',
  },
});
