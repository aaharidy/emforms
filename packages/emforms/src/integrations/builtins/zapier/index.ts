/**
 * Zapier (Free): a "Webhooks by Zapier" Catch Hook
 *
 * Same signed delivery as Webhooks; the URL must be on hooks.zapier.com. A listed Zapier app comes in v1.2.
 */

/**
 * Internal Dependencies
 */
import { webhookPreset } from '../webhook';

/** Zapier preset. */
export const zapierIntegration = webhookPreset({
  id: 'core/zapier',
  label: 'Zapier',
  icon: 'lightning',
  summary: 'Catch Hook URL',
  field: {
    kind: 'secret',
    label: 'Catch Hook URL',
    help: 'In Zapier, the URL of the "Catch Hook" trigger. It starts with https://hooks.zapier.com/.',
    helpUrl: 'https://help.zapier.com/hc/en-us/articles/8496288690317',
    placeholder: 'https://hooks.zapier.com/hooks/catch/…',
  },
  setup: {
    steps: [
      'In Zapier, create a Zap with the trigger "Webhooks by Zapier" → "Catch Hook".',
      'Copy the webhook URL Zapier shows and paste it here.',
      'Save, then use "Test send" on a form so Zapier can see the fields.',
    ],
    helpUrl: 'https://help.zapier.com/hc/en-us/articles/8496288690317',
  },
  hostRule: { hosts: ['hooks.zapier.com'], message: 'A Zapier Catch Hook URL starts with https://hooks.zapier.com/.' },
});
