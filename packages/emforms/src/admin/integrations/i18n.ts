/**
 * Integrations Admin Strings
 *
 * English only in v1; every string goes through `ti()` so it can be extracted. `{name}` placeholders only.
 * Merge into `admin/lib/i18n` when the admin lane lands (keys are prefixed `int.`).
 */

/** English strings by key. */
const EN = {
  'int.title': 'Integrations',
  'int.desc':
    'Connect an account once, then use it in any form. Choose what each form sends in the form’s Integrations tab.',
  'int.add': 'Add connection',
  'int.browse': 'Browse catalog',
  'int.tab.connections': 'Connections',
  'int.tab.catalog': 'Catalog',
  'int.loading': 'Loading connections…',
  'int.loadError.title': 'Connections couldn’t be loaded',
  'int.loadError.body':
    'The server answered with an error. Deliveries keep running in the background. Try again in a moment.',
  'int.retry': 'Try again',
  'int.empty.title': 'No connections yet',
  'int.empty.body':
    'A connection keeps an account’s key or URL in one safe place, so every form can send entries to it. Start with a webhook, or pick an app from the catalog.',
  'int.empty.webhook': 'Add a webhook',
  'int.denied.title': 'Integrations are for Admins',
  'int.denied.body':
    'Connections hold API keys, so only Admins can see or change them. Forms you edit can still use existing connections.',
  'int.col.connection': 'Connection',
  'int.col.account': 'Account',
  'int.col.used': 'Used by',
  'int.col.status': 'Status',
  'int.col.tested': 'Last tested',
  'int.col.actions': 'Actions',
  'int.used.one': '1 form',
  'int.used.other': '{count} forms',
  'int.used.none': 'No forms',
  'int.status.ok': 'Connected',
  'int.status.error': 'Error',
  'int.status.reconnect': 'Reconnect needed',
  'int.status.untested': 'Not tested',
  'int.tested.never': 'Never',
  'int.menu': 'Actions for {label}',
  'int.menu.test': 'Test connection',
  'int.menu.rename': 'Rename',
  'int.menu.replaceUrl': 'Replace URL',
  'int.menu.replaceSecret': 'Replace secret',
  'int.menu.delete': 'Delete…',
  'int.fix': 'Fix',
  'int.fix.label': 'Fix {label}',
  'int.test.running': 'Testing {label}…',
  'int.test.ok': '{label}: connected as {account}.',
  'int.test.delivered': '{label}: delivered, {status} in {ms} ms.',
  'int.test.failed': '{label}: {message}',
  'int.result.delivered': 'Delivered: {status} in {ms} ms',
  'int.result.connected': 'Connected as {account}',
  'int.result.failed': 'Failed: {message}',
  'int.catalog.automation': 'Automation',
  'int.catalog.automation.desc':
    'Send every entry to a workflow tool. Free, with signed requests and automatic retries.',
  'int.catalog.email': 'Email marketing',
  'int.catalog.crm': 'CRM',
  'int.catalog.database': 'Spreadsheets and databases',
  'int.catalog.notify': 'Notifications',
  'int.catalog.payments': 'Payments',
  'int.catalog.connect': 'Connect {label}',
  'int.catalog.connectShort': 'Connect',
  'int.connect.title': 'Connect {label}',
  'int.connect.webhook.title': 'Add a webhook',
  'int.connect.webhook.desc':
    'Each new entry is sent as JSON to this URL, signed so the receiver can check it came from your site.',
  'int.connect.key.desc': 'Paste the key. emforms checks it, then keeps it encrypted.',
  'int.connect.name': 'Name',
  'int.connect.required': 'Enter the {label}.',
  'int.connect.name.help': 'Shown when you pick this connection in a form.',
  'int.connect.where': 'Where to find it',
  'int.connect.steps': 'Set it up in {label}',
  'int.connect.save': 'Verify and save',
  'int.connect.saveWebhook': 'Save connection',
  'int.connect.saving': 'Checking…',
  'int.cancel': 'Cancel',
  'int.close': 'Close',
  'int.done': 'Done',
  'int.once.title': 'Connection saved',
  'int.once.body': 'Copy the signing secret now. You won’t see it again.',
  'int.once.copy': 'Copy',
  'int.once.copied': 'Copied',
  'int.code.copy': 'Copy {label}',
  'int.code.copied': '{label} copied',
  'int.replace.title': 'Replace the {field} for “{label}”',
  'int.replace.saved': 'Saved value',
  'int.replace.savedHelp': 'Saved values can’t be shown. Paste a new one to replace it.',
  'int.replace.new': 'New {field}',
  'int.rename.title': 'Rename “{label}”',
  'int.rename.save': 'Save name',
  'int.delete.title': 'Delete “{label}”?',
  'int.delete.used':
    '{count} forms send to it: {forms}. Their sends to it will stop. Entries already sent stay where they are.',
  'int.delete.unused': 'No form sends to it.',
  'int.delete.keep': 'Keep connection',
  'int.delete.confirm': 'Delete connection',
  'int.deleted': 'Deleted “{label}”.',
  'int.saved': 'Saved “{label}”.',
  'int.banner.error.title': '{label} stopped working',
  'int.banner.error.body': '{message} Deliveries that fail for this reason wait and are sent again once it is fixed.',
  'int.banner.error.bodyFailed':
    '{message} Deliveries that failed for this reason are not sent again by themselves. Fix it, then use Retry on them.',
  'int.banner.reconnect.title': 'Reconnect needed',
  'int.banner.reconnect.body':
    'The encryption key for saved secrets was replaced, so {count} connections can’t be read. Deliveries to them are paused, not lost. Re-enter each secret to fix them.',
  'int.banner.reconnect.action': 'Re-enter secrets',
  'int.banner.healed.title': 'Encryption key restored',
  'int.banner.healed.body':
    'The key for saved secrets was changed in the plugin settings, so emforms restored it from its backup copy. All connections work. Nothing to do.',
  'int.banner.dismiss': 'Dismiss',
  'int.banner.unavailable.title': 'Saved secrets are not available',
  'int.vault.code.VAULT_NO_SITE_KEY': 'Set EMDASH_ENCRYPTION_KEY on this site to store integration secrets.',
  'int.vault.code.VAULT_SITE_KEY_MALFORMED': 'EMDASH_ENCRYPTION_KEY is malformed. Restore it from your backup.',
  'int.vault.code.VAULT_SITE_KEY_CHANGED':
    'EMDASH_ENCRYPTION_KEY changed. Put the old key back (it can follow the new one, comma-separated) or reconnect your integrations.',
  'int.vault.code.VAULT_KEY_UNREADABLE':
    'The key for saved secrets could not be decrypted. Reconnect your integrations.',
  'int.vault.code.VAULT_UNAVAILABLE': 'Saved secrets are not available right now. Try again in a moment.',
  'int.oauth.connected': 'Connected as {account}.',
  'int.oauth.failed': 'Sign-in didn’t finish ({code}). Try connecting again.',
  'int.vault.title': 'Encryption key for saved secrets',
  'int.vault.body':
    'API keys, tokens and webhook URLs are encrypted on this site with their own key. EmDash encrypts that key again with EMDASH_ENCRYPTION_KEY, so back that variable up.',
  'int.vault.key': 'Key',
  'int.vault.keyValue': 'Key {kid}, created {date}',
  'int.vault.fingerprint': 'Fingerprint',
  'int.vault.backup': 'Backup copy',
  'int.vault.backup.ok': 'Matches',
  'int.vault.backup.bad': 'Restored on next use',
  'int.vault.rotate': 'Rotate key',
  'int.rotate.title': 'Rotate the encryption key?',
  'int.rotate.body':
    'All {count} connections are re-encrypted with a new key (key {next}). Deliveries keep running. It takes a few seconds; keep this page open until it finishes.',
  'int.rotate.progress': 'Re-encrypting {done} of {total}…',
  'int.rotate.done': 'Key rotated. Now using key {kid}.',
  'int.rotate.resume': 'A rotation is not finished ({done} of {total}). Rotate again to finish it.',
  'int.mcp': 'Let AI agents build forms and read reports with emforms tools: turn on MCP for emforms in Plugins.',
} as const;

/** One string key. */
export type IntegrationMessageKey = keyof typeof EN;

/** Returns the string for a key, filling `{name}` placeholders. */
export function ti(key: IntegrationMessageKey, values: Record<string, string | number> = {}): string {
  return EN[key].replace(/\{(\w+)\}/g, (_m, name: string) => String(values[name] ?? `{${name}}`));
}
