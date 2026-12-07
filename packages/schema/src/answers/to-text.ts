/**
 * Answer Text
 *
 * Plain text of an answer for CSV, emails, recall tokens and MCP. Option labels lose their markup.
 */

/**
 * Internal Dependencies
 */
import { OTHER_PREFIX } from '../fields/catalog';
import type { ChoiceSettings } from '../fields/choice';
import type { YesNoSettings } from '../fields/yes-no';
import { markupToText } from '../recall/inline';
import type { AnswerValue, FileRef } from '../types/entry';
import type { Field } from '../types/field';

/** Translation lookup `t(key, fallback)`; identity when omitted. */
export type TextLookup = (key: string, fallback: string) => string;

/** Options of `answerToText`. */
export interface AnswerTextOptions {
  /** Translations for option labels and yes/no words. */
  t?: TextLookup;
  /** Separator of list answers (default `, `). */
  separator?: string;
  /** Word for "Other" (default `Other`). */
  otherLabel?: string;
}

/** True for a list of file refs. */
function isFileList(value: AnswerValue): value is FileRef[] {
  return Array.isArray(value) && value.length > 0 && typeof value[0] === 'object' && value[0] !== null;
}

/** Text of one picked option id. */
function optionText(field: Field, pick: string, t: TextLookup, other: string): string {
  if (pick.startsWith(OTHER_PREFIX)) return `${other}: ${pick.slice(OTHER_PREFIX.length)}`;
  const option = ((field.settings as Partial<ChoiceSettings>).options ?? []).find((o) => o.id === pick);
  return option ? markupToText(t(`${field.id}.options.${option.id}`, option.label)) : pick;
}

/** Plain text of an answer; `''` for no answer. */
export function answerToText(
  field: Field | undefined,
  value: AnswerValue | undefined,
  options: AnswerTextOptions = {},
): string {
  if (value === null || value === undefined) return '';
  const t: TextLookup = options.t ?? ((_k, fallback) => fallback);
  const sep = options.separator ?? ', ';
  if (isFileList(value)) return value.map((f) => f.filename).join(sep);
  if (field?.type === 'core/choice') {
    const picks = Array.isArray(value) ? value : [String(value)];
    return picks.map((p) => optionText(field, String(p), t, options.otherLabel ?? 'Other')).join(sep);
  }
  if (typeof value === 'boolean') {
    const s = (field?.settings ?? {}) as YesNoSettings;
    if (field?.type === 'core/yes_no') {
      return value
        ? t(`${field.id}.settings.yesLabel`, s.yesLabel ?? 'Yes')
        : t(`${field.id}.settings.noLabel`, s.noLabel ?? 'No');
    }
    return value ? 'Yes' : 'No';
  }
  if (Array.isArray(value)) return value.map(String).join(sep);
  return String(value);
}
