/**
 * Admin Strings
 *
 * v1 ships English only; every admin string goes through `t()` so it can be extracted later. `{name}` placeholders only.
 */

/**
 * Internal Dependencies
 */
import { BUILDER } from './en/builder';
import { BUILDER_CARE } from './en/builder-care';
import { BUILDER_UX } from './en/builder-ux';
import { COMMON } from './en/common';
import { ENTRIES } from './en/entries';
import { FIELDS } from './en/fields';
import { FORMS } from './en/forms';
import { LOGIC } from './en/logic';
import { REPORTS } from './en/reports';
import { SETTINGS } from './en/settings';

/** English strings by key. */
const EN = {
  ...COMMON,
  ...FORMS,
  ...BUILDER,
  ...BUILDER_UX,
  ...BUILDER_CARE,
  ...FIELDS,
  ...LOGIC,
  ...ENTRIES,
  ...REPORTS,
  ...SETTINGS,
} as const;

/** One string key. */
export type MessageKey = keyof typeof EN;

/** Returns the string for a key, filling `{name}` placeholders. */
export function t(key: MessageKey, values: Record<string, string | number> = {}): string {
  return EN[key].replace(/\{(\w+)\}/g, (_m, name: string) => String(values[name] ?? `{${name}}`));
}

/** Picks the singular or plural key by count (English rules; ICU plurals come with translations). */
export function tn(
  one: MessageKey,
  other: MessageKey,
  count: number,
  values: Record<string, string | number> = {},
): string {
  return t(count === 1 ? one : other, { count, ...values });
}
