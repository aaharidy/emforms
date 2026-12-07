/**
 * Core Field Types (schema layer)
 *
 * Settings, answer shapes, Zod settings schemas and defaults of the 17 core types.
 * The pure catalog lives in `catalog.ts`, so the browser entries never load Zod.
 */

/**
 * Internal Dependencies
 */
import type { ChoiceSettings, ChoiceValue } from './choice';
import type { ConsentSettings, ConsentValue } from './consent';
import type { DateSettings, DateValue } from './date';
import type { EmailSettings, EmailValue } from './email';
import type { FileSettings, FileValue } from './file';
import type { HiddenSettings, HiddenValue } from './hidden';
import type { LongTextSettings, LongTextValue } from './long-text';
import type { NpsSettings, NpsValue } from './nps';
import type { NumberSettings, NumberValue } from './number';
import type { PageBreakSettings, PageBreakValue } from './page-break';
import type { PhoneSettings, PhoneValue } from './phone';
import type { RatingSettings, RatingValue } from './rating';
import type { ScaleSettings, ScaleValue } from './scale';
import type { ShortTextSettings, ShortTextValue } from './short-text';
import type { StatementSettings, StatementValue } from './statement';
import type { UrlSettings, UrlValue } from './url';
import type { YesNoSettings, YesNoValue } from './yes-no';

export * from './catalog';
export * from './choice';
export * from './consent';
export * from './date';
export * from './email';
export * from './file';
export * from './hidden';
export * from './long-text';
export * from './nps';
export * from './number';
export * from './page-break';
export * from './phone';
export * from './rating';
export * from './registry';
export * from './scale';
export * from './short-text';
export * from './statement';
export * from './url';
export * from './yes-no';

/** Settings shape per core field type. */
export interface CoreFieldSettingsMap {
  /** One-line text. */
  'core/short_text': ShortTextSettings;
  /** Multi-line text. */
  'core/long_text': LongTextSettings;
  /** Email address. */
  'core/email': EmailSettings;
  /** Phone number. */
  'core/phone': PhoneSettings;
  /** Web address. */
  'core/url': UrlSettings;
  /** Number. */
  'core/number': NumberSettings;
  /** Date or date-time. */
  'core/date': DateSettings;
  /** Radio, dropdown or cards, single or multiple. */
  'core/choice': ChoiceSettings;
  /** Yes / no. */
  'core/yes_no': YesNoSettings;
  /** Consent checkbox. */
  'core/consent': ConsentSettings;
  /** Star / heart / thumb rating. */
  'core/rating': RatingSettings;
  /** Net Promoter Score. */
  'core/nps': NpsSettings;
  /** Opinion scale. */
  'core/scale': ScaleSettings;
  /** File upload. */
  'core/file': FileSettings;
  /** Hidden value. */
  'core/hidden': HiddenSettings;
  /** Text block. */
  'core/statement': StatementSettings;
  /** Page break. */
  'core/page_break': PageBreakSettings;
}

/** Answer shape per core field type (`never` = no answer). */
export interface CoreAnswerMap {
  /** One-line text. */
  'core/short_text': ShortTextValue;
  /** Multi-line text. */
  'core/long_text': LongTextValue;
  /** Email address. */
  'core/email': EmailValue;
  /** Phone number. */
  'core/phone': PhoneValue;
  /** Web address. */
  'core/url': UrlValue;
  /** Number. */
  'core/number': NumberValue;
  /** Date or date-time. */
  'core/date': DateValue;
  /** Option id(s). */
  'core/choice': ChoiceValue;
  /** Yes / no. */
  'core/yes_no': YesNoValue;
  /** Consent given. */
  'core/consent': ConsentValue;
  /** Rating. */
  'core/rating': RatingValue;
  /** NPS 0-10. */
  'core/nps': NpsValue;
  /** Scale value. */
  'core/scale': ScaleValue;
  /** Files. */
  'core/file': FileValue;
  /** Hidden value. */
  'core/hidden': HiddenValue;
  /** No answer. */
  'core/statement': StatementValue;
  /** No answer. */
  'core/page_break': PageBreakValue;
}
