/**
 * Question Label
 *
 * One plain line for a question in builder selects and lists: "03 · What is the main reason for your score of [01]?".
 * Recall tokens never show raw.
 */

/**
 * Internal Dependencies
 */
import type { Field } from '@emforms/schema';
import { t } from '@/admin/lib/i18n';
import { labelText } from '@/admin/lib/spine';

/** The label as plain text (recall as `[01]`), or "Untitled question". */
export function plainLabel(field: Pick<Field, 'label'>, numbers: ReadonlyMap<string, string>): string {
  return labelText(field.label ?? '', numbers).trim() || t('outline.untitled');
}

/** "03 · label" for a select option (`H` for hidden fields). */
export function questionOption(
  field: Pick<Field, 'id' | 'label'>,
  numbers: ReadonlyMap<string, string>,
  fallback = '',
): string {
  const num = numbers.get(field.id) ?? fallback;
  return num ? `${num} · ${plainLabel(field, numbers)}` : plainLabel(field, numbers);
}
