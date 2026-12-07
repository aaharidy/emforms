/**
 * Core Field Settings Registry
 *
 * Zod settings schema and defaults per core type, plus `createField()` for the builder, MCP and templates.
 */

/**
 * External Dependencies
 */
import type { ZodType } from 'zod';

/**
 * Internal Dependencies
 */
import type { Id } from '../ids';
import type { Field } from '../types/field';
import { CORE_TYPE_VERSIONS, type CoreFieldType, isPiiByDefault } from './catalog';
import { CHOICE_DEFAULTS, choiceSettingsSchema } from './choice';
import { CONSENT_DEFAULTS, consentSettingsSchema } from './consent';
import { DATE_DEFAULTS, dateSettingsSchema } from './date';
import { EMAIL_DEFAULTS, emailSettingsSchema } from './email';
import { FILE_DEFAULTS, fileSettingsSchema } from './file';
import { HIDDEN_DEFAULTS, hiddenSettingsSchema } from './hidden';
import type { CoreFieldSettingsMap } from './index';
import { LONG_TEXT_DEFAULTS, longTextSettingsSchema } from './long-text';
import { NPS_DEFAULTS, npsSettingsSchema } from './nps';
import { NUMBER_DEFAULTS, numberSettingsSchema } from './number';
import { PAGE_BREAK_DEFAULTS, pageBreakSettingsSchema } from './page-break';
import { PHONE_DEFAULTS, phoneSettingsSchema } from './phone';
import { RATING_DEFAULTS, ratingSettingsSchema } from './rating';
import { SCALE_DEFAULTS, scaleSettingsSchema } from './scale';
import { SHORT_TEXT_DEFAULTS, shortTextSettingsSchema } from './short-text';
import { STATEMENT_DEFAULTS, statementSettingsSchema } from './statement';
import { URL_DEFAULTS, urlSettingsSchema } from './url';
import { YES_NO_DEFAULTS, yesNoSettingsSchema } from './yes-no';

/** Zod settings schema of every core type. */
export const CORE_SETTINGS_SCHEMAS: { readonly [K in CoreFieldType]: ZodType<CoreFieldSettingsMap[K]> } = {
  'core/short_text': shortTextSettingsSchema,
  'core/long_text': longTextSettingsSchema,
  'core/email': emailSettingsSchema,
  'core/phone': phoneSettingsSchema,
  'core/url': urlSettingsSchema,
  'core/number': numberSettingsSchema,
  'core/date': dateSettingsSchema,
  'core/choice': choiceSettingsSchema,
  'core/yes_no': yesNoSettingsSchema,
  'core/consent': consentSettingsSchema,
  'core/rating': ratingSettingsSchema,
  'core/nps': npsSettingsSchema,
  'core/scale': scaleSettingsSchema,
  'core/file': fileSettingsSchema,
  'core/hidden': hiddenSettingsSchema,
  'core/statement': statementSettingsSchema,
  'core/page_break': pageBreakSettingsSchema,
};

/** Default settings of every core type (`createField()` copies them). */
export const CORE_DEFAULT_SETTINGS: { readonly [K in CoreFieldType]: CoreFieldSettingsMap[K] } = {
  'core/short_text': SHORT_TEXT_DEFAULTS,
  'core/long_text': LONG_TEXT_DEFAULTS,
  'core/email': EMAIL_DEFAULTS,
  'core/phone': PHONE_DEFAULTS,
  'core/url': URL_DEFAULTS,
  'core/number': NUMBER_DEFAULTS,
  'core/date': DATE_DEFAULTS,
  'core/choice': CHOICE_DEFAULTS,
  'core/yes_no': YES_NO_DEFAULTS,
  'core/consent': CONSENT_DEFAULTS,
  'core/rating': RATING_DEFAULTS,
  'core/nps': NPS_DEFAULTS,
  'core/scale': SCALE_DEFAULTS,
  'core/file': FILE_DEFAULTS,
  'core/hidden': HIDDEN_DEFAULTS,
  'core/statement': STATEMENT_DEFAULTS,
  'core/page_break': PAGE_BREAK_DEFAULTS,
};

/** Optional parts of a new field. */
export type CreateFieldOptions<K extends CoreFieldType> = Partial<
  Pick<Field, 'description' | 'required' | 'width' | 'hiddenByDefault' | 'pii' | 'ext'>
> & {
  /** Settings merged over the defaults. */
  settings?: Partial<CoreFieldSettingsMap[K]>;
};

/** Builds a core field with default settings (merged with `options.settings`), the current typeVersion and the pii default. */
export function createField<K extends CoreFieldType>(
  type: K,
  id: Id,
  label: string,
  options: CreateFieldOptions<K> = {},
): Field {
  const { settings, ...rest } = options;
  const base = JSON.parse(JSON.stringify(CORE_DEFAULT_SETTINGS[type])) as CoreFieldSettingsMap[K];
  const field = {
    id,
    type,
    typeVersion: CORE_TYPE_VERSIONS[type],
    label,
    settings: { ...base, ...settings },
    ...rest,
  } as Field;
  if (isPiiByDefault(type) && field.pii === undefined) field.pii = true;
  return field;
}
