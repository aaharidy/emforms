/**
 * Translation Overlay Types
 *
 * The renderer reads the overlay in v1; the admin UI for it ships in v1.1.
 */

/**
 * Overlay key: `<fieldId>.label`, `<fieldId>.description`, `<fieldId>.options.<optionId>`,
 * `<fieldId>.settings.<name>` (placeholder, body, lowLabel...), `endings.<id>.title`, `endings.<id>.body`, `labels.<name>`.
 */
export type I18nKey =
  | `${string}.label`
  | `${string}.description`
  | `${string}.options.${string}`
  | `${string}.settings.${string}`
  | `endings.${string}.title`
  | `endings.${string}.body`
  | `labels.${string}`;

/** Language code, BCP 47 (e.g. `en`, `ar`, `pt-BR`). */
export type LanguageTag = string;

/** Translation overlay on a form definition. Missing keys fall back to the default text. */
export interface FormI18n {
  /** Language of the base text. */
  default: LanguageTag;
  /** Translations per language, keyed by overlay key. */
  translations: Record<LanguageTag, Partial<Record<I18nKey, string>>>;
}
