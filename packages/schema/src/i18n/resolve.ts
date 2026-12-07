/**
 * Translation Overlay Resolver
 *
 * Picks a language and applies the overlay; missing keys fall back to the base text.
 */

/**
 * Internal Dependencies
 */
import type { ChoiceSettings } from '../fields/choice';
import type { Field } from '../types/field';
import type { FormDefinition } from '../types/form';
import type { FormI18n, I18nKey, LanguageTag } from '../types/i18n';
import { TRANSLATABLE_SETTINGS } from './keys';

/** Translation lookup: `t(key, fallback)`. */
export type Translator = (key: string, fallback: string) => string;

/** Primary subtag, lower-cased (`pt-BR` → `pt`). */
function primary(tag: string): string {
  return tag.split('-')[0]?.toLowerCase() ?? '';
}

/**
 * Best language for a request (e.g. `Accept-Language` order): exact tag, then same primary language,
 * else the form's default. Case-insensitive.
 */
export function pickLanguage(
  i18n: FormI18n | undefined,
  requested: string | readonly string[] | undefined,
): LanguageTag {
  const fallback = i18n?.default ?? 'en';
  if (!i18n || requested === undefined) return fallback;
  const available = [i18n.default, ...Object.keys(i18n.translations ?? {})];
  const wanted = (typeof requested === 'string' ? [requested] : requested).filter(
    (t) => typeof t === 'string' && t !== '',
  );
  for (const want of wanted) {
    const exact = available.find((a) => a.toLowerCase() === want.toLowerCase());
    if (exact) return exact;
    const base = available.find((a) => primary(a) === primary(want));
    if (base) return base;
  }
  return fallback;
}

/** Lookup for one language; the default language (or an unknown one) returns the fallback text. */
export function createTranslator(i18n: FormI18n | undefined, lang: LanguageTag): Translator {
  const table = i18n && lang !== i18n.default ? i18n.translations?.[lang] : undefined;
  if (!table) return (_key, fallback) => fallback;
  return (key, fallback) => {
    const v = table[key as I18nKey];
    return typeof v === 'string' && v.trim() !== '' ? v : fallback;
  };
}

/** One field with its visitor texts translated. */
function translateField(field: Field, t: Translator): Field {
  const settings: Record<string, unknown> = { ...field.settings };
  for (const name of TRANSLATABLE_SETTINGS) {
    const v = settings[name];
    if (typeof v === 'string' && v !== '') settings[name] = t(`${field.id}.settings.${name}`, v);
  }
  if (field.type === 'core/choice' && Array.isArray(settings.options)) {
    settings.options = (settings.options as ChoiceSettings['options']).map((o) => ({
      ...o,
      label: t(`${field.id}.options.${o.id}`, o.label),
    }));
  }
  const out: Field = { ...field, label: t(`${field.id}.label`, field.label), settings };
  if (field.description !== undefined) out.description = t(`${field.id}.description`, field.description);
  return out;
}

/** Definition with every visitor text in `lang` (ids, logic and settings shape unchanged). New object; input untouched. */
export function translateDefinition(definition: FormDefinition, lang: LanguageTag): FormDefinition {
  const t = createTranslator(definition.i18n, lang);
  if (!definition.i18n || lang === definition.i18n.default) return definition;
  const labels = definition.display.labels;
  return {
    ...definition,
    fields: definition.fields.map((f) => translateField(f, t)),
    endings: definition.endings.map((e) => ({
      ...e,
      title: t(`endings.${e.id}.title`, e.title),
      body: t(`endings.${e.id}.body`, e.body),
    })),
    display: {
      ...definition.display,
      labels: {
        submit: t('labels.submit', labels.submit),
        next: t('labels.next', labels.next),
        back: t('labels.back', labels.back),
      },
    },
  };
}
