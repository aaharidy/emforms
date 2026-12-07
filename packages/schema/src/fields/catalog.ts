/**
 * Core Field Type Catalog
 *
 * Pure constants (no Zod), so the browser bundle of logic and answers stays small.
 */

/** The 17 core field type ids, in palette order. */
export const CORE_FIELD_TYPES = [
  'core/short_text',
  'core/long_text',
  'core/email',
  'core/phone',
  'core/url',
  'core/number',
  'core/date',
  'core/choice',
  'core/yes_no',
  'core/consent',
  'core/rating',
  'core/nps',
  'core/scale',
  'core/file',
  'core/hidden',
  'core/statement',
  'core/page_break',
] as const;

/** One core field type id. */
export type CoreFieldType = (typeof CORE_FIELD_TYPES)[number];

/** Core types that take no answer (layout only). */
export const LAYOUT_FIELD_TYPES = ['core/statement', 'core/page_break'] as const satisfies readonly CoreFieldType[];

/** Core types that hold personal data by default (`pii: true`). */
export const PII_FIELD_TYPES = ['core/email', 'core/phone', 'core/file'] as const satisfies readonly CoreFieldType[];

/** Shape class of an answer; drives logic operators and text output. */
export type AnswerKind = 'text' | 'number' | 'date' | 'choice' | 'boolean' | 'file' | 'none';

/** Answer kind of each core type. */
export const CORE_ANSWER_KINDS: Readonly<Record<CoreFieldType, AnswerKind>> = {
  'core/short_text': 'text',
  'core/long_text': 'text',
  'core/email': 'text',
  'core/phone': 'text',
  'core/url': 'text',
  'core/number': 'number',
  'core/date': 'date',
  'core/choice': 'choice',
  'core/yes_no': 'boolean',
  'core/consent': 'boolean',
  'core/rating': 'number',
  'core/nps': 'number',
  'core/scale': 'number',
  'core/file': 'file',
  'core/hidden': 'text',
  'core/statement': 'none',
  'core/page_break': 'none',
};

/** Current `typeVersion` of every core type (bump with a settings migrator). */
export const CORE_TYPE_VERSIONS: Readonly<Record<CoreFieldType, number>> = {
  'core/short_text': 1,
  'core/long_text': 1,
  'core/email': 1,
  'core/phone': 1,
  'core/url': 1,
  'core/number': 1,
  'core/date': 1,
  'core/choice': 1,
  'core/yes_no': 1,
  'core/consent': 1,
  'core/rating': 1,
  'core/nps': 1,
  'core/scale': 1,
  'core/file': 1,
  'core/hidden': 1,
  'core/statement': 1,
  'core/page_break': 1,
};

/** True for one of the 17 core type ids. */
export function isCoreFieldType(type: string): type is CoreFieldType {
  return (CORE_FIELD_TYPES as readonly string[]).includes(type);
}

/** Answer kind of a type; add-on types are `text` unless the caller knows better. */
export function answerKindOf(type: string): AnswerKind {
  return isCoreFieldType(type) ? CORE_ANSWER_KINDS[type] : 'text';
}

/** True when a field of this type stores an answer. */
export function takesAnswer(type: string): boolean {
  return answerKindOf(type) !== 'none';
}

/** Default `pii` flag of a type. */
export function isPiiByDefault(type: string): boolean {
  return (PII_FIELD_TYPES as readonly string[]).includes(type);
}

/** Default max length of a `core/short_text` answer. */
export const SHORT_TEXT_DEFAULT_MAX = 255;

/** Prefix of a `core/choice` "Other" answer (`other:<text>`). */
export const OTHER_PREFIX = 'other:';

/** Max characters of the "Other" text. */
export const MAX_OTHER_CHARS = 200;

/** File types refused whatever `accept` says (active content). */
export const REFUSED_FILE_TYPES: readonly string[] = [
  'image/svg+xml',
  'text/html',
  'application/xhtml+xml',
  'text/xml',
  'application/xml',
  'text/javascript',
  'application/javascript',
  'application/x-msdownload',
  '.svg',
  '.svgz',
  '.html',
  '.htm',
  '.xhtml',
  '.xml',
  '.js',
  '.mjs',
  '.exe',
];
