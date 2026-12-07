/**
 * Translatable Keys
 *
 * Every overlay key of a definition with its base text (what the translations UI lists).
 */

/**
 * Internal Dependencies
 */
import type { ChoiceOption } from '../fields/choice';
import type { FormDefinition } from '../types/form';
import type { I18nKey } from '../types/i18n';

/** String settings that visitors see, per name (other settings are not translated). */
export const TRANSLATABLE_SETTINGS: readonly string[] = [
  'placeholder',
  'body',
  'buttonLabel',
  'text',
  'lowLabel',
  'highLabel',
  'yesLabel',
  'noLabel',
  'title',
  'unit',
];

/** Base text by overlay key, in form order. */
export function i18nKeysOf(definition: FormDefinition): Map<I18nKey, string> {
  const keys = new Map<I18nKey, string>();
  for (const f of definition.fields) {
    keys.set(`${f.id}.label`, f.label);
    if (f.description) keys.set(`${f.id}.description`, f.description);
    const settings = (f.settings ?? {}) as Record<string, unknown>;
    for (const name of TRANSLATABLE_SETTINGS) {
      const v = settings[name];
      if (typeof v === 'string' && v !== '') keys.set(`${f.id}.settings.${name}`, v);
    }
    if (f.type === 'core/choice' && Array.isArray(settings.options)) {
      for (const o of settings.options as ChoiceOption[]) keys.set(`${f.id}.options.${o.id}`, o.label);
    }
  }
  for (const e of definition.endings) {
    keys.set(`endings.${e.id}.title`, e.title);
    if (e.body) keys.set(`endings.${e.id}.body`, e.body);
  }
  const labels = definition.display?.labels;
  if (labels) for (const [name, text] of Object.entries(labels)) keys.set(`labels.${name}`, text);
  return keys;
}
