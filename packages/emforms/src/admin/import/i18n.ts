/**
 * Import Admin Strings
 *
 * English only in v1; every string goes through `tim()` so it can be extracted. `{name}` placeholders only.
 * Merge into `admin/lib/i18n` when the admin lane lands (keys are prefixed `imp.`).
 */

/** English strings by key. */
const EN = {
  'imp.title': 'Import from EmDash Forms',
  'imp.desc':
    'Bring your forms and, if you like, their entries over from the EmDash Forms plugin. Nothing is copied until you select Import, and your old forms stay where they are.',
  'imp.loading': 'Looking for forms in EmDash Forms…',
  'imp.checking': 'Checking how each form maps…',
  'imp.missing.title': 'EmDash Forms isn’t turned on',
  'imp.missing.open': 'Open Plugins',
  'imp.missing.body':
    'This page reads forms from the EmDash Forms plugin. Turn it on under Plugins, then open this page again.',
  'imp.denied.title': 'Importing is for Admins',
  'imp.denied.body': 'An import creates forms and copies entries, so only Admins can run it.',
  'imp.empty.title': 'No forms to import',
  'imp.empty.body': 'EmDash Forms has no forms on this site yet.',
  'imp.error.title': 'Forms couldn’t be loaded',
  'imp.error.body': 'The server answered with an error ({code}). Try again in a moment.',
  'imp.retry': 'Try again',
  'imp.unreadable': '{count} form(s) could not be read and are not listed. Update EmDash Forms and try again.',
  'imp.select': 'Import “{name}”',
  'imp.slug': 'Draft at /f/{slug}',
  'imp.entries': '{count} entries',
  'imp.before': 'Imported before',
  'imp.blocked': 'Can’t be imported',
  'imp.fields': 'Fields ({count})',
  'imp.col.field': 'Field',
  'imp.col.from': 'In EmDash Forms',
  'imp.col.to': 'In emforms',
  'imp.col.notes': 'Notes',
  'imp.notMapped': 'Not imported',
  'imp.notes.dropped': 'Not imported',
  'imp.notes.changed': 'Changed',
  'imp.withEntries': 'Also import entries',
  'imp.withEntries.help':
    'Entries are copied without IP addresses, browser details or notes. Uploaded files stay in the media library.',
  'imp.run': 'Import {count} form(s)',
  'imp.running': 'Importing “{name}”: {done} of {total} entries',
  'imp.runningForm': 'Importing “{name}”…',
  'imp.done.title': 'Import finished',
  'imp.done.body': 'New forms are drafts. Review each one and publish it when it looks right.',
  'imp.result.ok': '“{name}”: {what}, {imported} entries copied',
  'imp.result.created': 'draft created',
  'imp.result.found': 'draft already here',
  'imp.result.dupes': '{count} were already here',
  'imp.result.files': '{count} files stay in the media library',
  'imp.result.failed': '“{name}” wasn’t imported ({code}). The other forms were not affected.',
  'imp.open': 'Open the draft',
  'imp.again': 'Check again',
} as const;

/** One string key. */
export type ImportKey = keyof typeof EN;

/** Returns the string for a key, filling `{name}` placeholders. */
export function tim(key: ImportKey, values: Record<string, string | number> = {}): string {
  return EN[key].replace(/\{(\w+)\}/g, (_m, name: string) => String(values[name] ?? `{${name}}`));
}
