/**
 * Make (Free): a Make "Custom webhook"
 *
 * Same signed delivery as Webhooks; the URL must be on a make.com hook host. A listed Make app comes in v1.2.
 */

/**
 * Internal Dependencies
 */
import { webhookPreset } from '../webhook';

/** Make preset. */
export const makeIntegration = webhookPreset({
  id: 'core/make',
  label: 'Make',
  icon: 'flow-arrow',
  summary: 'Custom webhook URL',
  field: {
    kind: 'secret',
    label: 'Webhook address',
    help: 'In Make, the address of the "Custom webhook" module, like https://hook.eu2.make.com/….',
    helpUrl: 'https://www.make.com/en/help/tools/webhooks',
    placeholder: 'https://hook.eu2.make.com/…',
  },
  setup: {
    steps: [
      'In Make, add the module "Webhooks" → "Custom webhook" and create a webhook.',
      'Copy its address and paste it here.',
      'Save, then use "Test send" on a form so Make can work out the data structure.',
    ],
    helpUrl: 'https://www.make.com/en/help/tools/webhooks',
  },
  hostRule: { hosts: ['*.make.com'], message: 'A Make webhook address looks like https://hook.eu2.make.com/….' },
});
