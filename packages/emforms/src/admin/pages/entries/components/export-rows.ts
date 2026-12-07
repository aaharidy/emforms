/**
 * Export Rows
 *
 * CSV rows from entries (spine-numbered headers, formula guard in `toCsv`), removed-question columns, file name.
 */

/**
 * Internal Dependencies
 */
import { answerToText } from '@emforms/schema/client';
import type { EntryDoc, Field } from '@emforms/schema';
import { t } from '@/admin/lib/i18n';
import { spineNumbers } from '@/admin/lib/spine';

/** Turns entries into CSV rows; only `numbered` questions (the current form) get spine numbers. */
export function buildRows(
  rows: ReadonlyArray<{ id: string; doc: EntryDoc }>,
  fields: readonly Field[],
  details: boolean,
  numbered: readonly Field[] = fields,
): string[][] {
  const numbers = spineNumbers(numbered);
  const head = [
    ...(details ? [t('export.colId'), t('export.colDate'), t('export.colStatus'), t('export.colRev')] : []),
    ...fields.map((f) => `${numbers.get(f.id) ?? ''} ${f.label}`.trim()),
  ];
  const body = rows.map(({ id, doc }) => [
    ...(details ? [id, doc.createdAt, String(doc.status), String(doc.formRev)] : []),
    ...fields.map((f) => answerToText(f, doc.answers[f.id], { separator: '; ' })),
  ]);
  return [head, ...body];
}

/**
 * Questions answered in exported entries that the current form no longer has (removed in a later version).
 * Labels come from the version each entry answered (`fieldsOf` loads one entry per version); answers are kept.
 */
export async function removedQuestions(
  rows: ReadonlyArray<{ id: string; doc: EntryDoc }>,
  current: readonly Field[],
  fieldsOf: (entryId: string) => Promise<readonly Field[]>,
): Promise<Field[]> {
  const known = new Set(current.map((f) => f.id));
  const missing = new Set<string>();
  const sample = new Map<number, string>();
  for (const { id, doc } of rows) {
    const extra = Object.keys(doc.answers).filter((k) => !known.has(k));
    for (const k of extra) missing.add(k);
    if (extra.length && !sample.has(doc.formRev)) sample.set(doc.formRev, id);
  }
  const found = new Map<string, Field>();
  for (const entryId of sample.values()) {
    for (const f of await fieldsOf(entryId)) if (missing.has(f.id) && !found.has(f.id)) found.set(f.id, f);
  }
  return [...missing].map((id) => {
    const f = found.get(id) ?? ({ id, type: 'core/short_text', typeVersion: 1, label: id, settings: {} } as Field);
    return { ...f, label: t('export.removed', { label: f.label }) };
  });
}

/** File name: the form title as a slug plus the date ("contact-e2e-2026-11-16.csv"). */
export function exportFileName(title: string, now: Date = new Date()): string {
  const slug = title
    .toLowerCase()
    .replace(/[^\w-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
  return `${slug || 'entries'}-${now.toISOString().slice(0, 10)}.csv`;
}
