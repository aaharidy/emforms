/**
 * Builder Integrations Strings
 *
 * English only in v1; `{name}` placeholders only. Keys prefixed `intb.` (merge into `admin/lib/i18n` later).
 */

/** English strings by key. */
const EN = {
  'intb.title': 'Send entries to other tools',
  'intb.desc':
    'Each new entry goes to every integration that’s on. Failed sends retry by themselves. Changes here apply as soon as they save; no need to publish.',
  'intb.add': 'Add integration',
  'intb.empty.title': 'This form doesn’t send entries anywhere yet',
  'intb.empty.body':
    'Send each entry to Zapier, Make, n8n or your own webhook. Emails to your team are set in Settings → Notifications.',
  'intb.row.full': 'Sends every answer, keyed by question id',
  'intb.row.fullMapped': 'Sends every answer, plus {count} mapped fields',
  'intb.row.noPii': 'leaves out personal data',
  'intb.row.mapped.one': '1 field mapped',
  'intb.row.mapped': '{count} fields mapped',
  'intb.row.when': 'only when its conditions match',
  'intb.row.toggle': 'Send entries to {label}',
  'intb.row.expand': 'Settings for {label}',
  'intb.row.remove': 'Remove from form',
  'intb.row.removed': 'Removed {label} from this form.',
  'intb.row.removedBody': 'Past deliveries stay in the log.',
  'intb.row.missing': 'The connection was deleted. Pick another one.',
  'intb.row.deletedConn': 'Deleted connection',
  'intb.connection': 'Connection',
  'intb.what': 'What gets sent',
  'intb.what.body':
    'The full entry as JSON, signed with your secret (Standard Webhooks). Leave out personal data with the switch below.',
  'intb.pii': 'Leave out personal data',
  'intb.pii.help': 'Drops {list}, which are marked as personal data.',
  'intb.pii.none': 'No question is marked as personal data.',
  'intb.test': 'Test send',
  'intb.test.help': 'Uses the latest entry, or sample answers when there is none yet.',
  'intb.test.running': 'Sending a test entry…',
  'intb.test.ok': 'Sent ({ref}).',
  'intb.test.okSample': 'Sent sample answers ({ref}). No entries yet, so emforms made them up.',
  'intb.test.failed': 'Not sent: {message}',
  'intb.test.failedNoMessage': 'Not sent. The tool gave no reason.',
  'intb.test.code': 'Error code: {code}',
  'intb.error': '{label} isn’t working: {message} Entries from this form wait and are sent again once it is fixed.',
  'intb.errorFailed': '{label} isn’t working: {message} Fix it, then use Retry on the failed deliveries.',
  'intb.fix': 'Fix connection',
  'intb.workersFree':
    'This form sends to {count} places. On Workers Free, some of them are sent by the next cron run, up to a minute later.',
  'intb.dialog.title': 'Add an integration',
  'intb.dialog.desc': 'Pick where entries from this form should go.',
  'intb.dialog.saved': 'Your connections',
  'intb.dialog.new': 'Connect a new tool',
  'intb.dialog.manage': 'Manage connections',
  'intb.dialog.cancel': 'Cancel',
  'intb.dialog.search': 'Search tools and connections',
  'intb.dialog.category': 'Category',
  'intb.dialog.all': 'All',
  'intb.dialog.added': 'Added',
  'intb.dialog.attention': 'Needs attention',
  'intb.dialog.none': 'Nothing matches “{q}”.',
  'intb.readOnly': 'You can view these integrations but not change them.',
} as const;

/** One string key. */
export type BuilderIntegrationKey = keyof typeof EN;

/** Returns the string for a key, filling `{name}` placeholders. */
export function tb(key: BuilderIntegrationKey, values: Record<string, string | number> = {}): string {
  return EN[key].replace(/\{(\w+)\}/g, (_m, name: string) => String(values[name] ?? `{${name}}`));
}
