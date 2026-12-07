/**
 * Worker Entry
 *
 * EmDash's handler plus the scheduled handler (needed for index creation and emforms cron).
 */

import handler, { createScheduledHandler, PluginBridge } from '@emdash-cms/cloudflare/worker';

export { PluginBridge };

export default {
  ...handler,
  scheduled: createScheduledHandler(),
} satisfies ExportedHandler;
