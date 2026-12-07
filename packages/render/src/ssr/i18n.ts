/**
 * Translation Lookup and Text Direction
 */

/**
 * Internal Dependencies
 */
import type { FormDefinition } from '@emforms/schema';
import { createTranslator } from '@emforms/schema/client';
import { formatMessage } from '../shared/format';
import { ERROR_MESSAGES, MESSAGES, type MessageKey, type MessageOverrides } from './messages';

/** Languages written right to left (primary subtag). */
const RTL_LANGS = new Set(['ar', 'arc', 'ckb', 'dv', 'fa', 'he', 'iw', 'ks', 'ps', 'sd', 'ug', 'ur', 'yi']);

/** Text helpers for one render. */
export interface TextSource {
  /** Language rendered. */
  lang: string;
  /** Overlay lookup with fallback to the base text. */
  t(key: string, fallback: string): string;
  /** Visitor message (site overrides, else the default). */
  msg(key: MessageKey, params?: Record<string, string | number>): string;
  /** Error text for a code (unknown codes → `INVALID`). */
  err(code: string, params?: Record<string, string | number>): string;
}

/** Returns `rtl` for right-to-left languages, else `ltr`. */
export function directionOf(lang: string): 'ltr' | 'rtl' {
  const primary = lang.toLowerCase().split(/[-_]/)[0] ?? '';
  return RTL_LANGS.has(primary) || /-arab\b/i.test(lang) ? 'rtl' : 'ltr';
}

/** Builds the text source for a definition, a language and message overrides. */
export function textSource(definition: FormDefinition, lang: string, overrides: MessageOverrides = {}): TextSource {
  const t = createTranslator(definition.i18n, lang);
  const pick = (key: string, base: string): string => overrides[key as MessageKey] ?? base;
  return {
    lang,
    t,
    msg: (key, params) => formatMessage(pick(key, MESSAGES[key]), params),
    err: (code, params) => {
      const known = code in ERROR_MESSAGES ? code : 'INVALID';
      const base = ERROR_MESSAGES[known as keyof typeof ERROR_MESSAGES];
      // a site that translated only `REQUIRED` keeps its language for the per-type texts
      const fallback = known.startsWith('REQUIRED_') ? (overrides.REQUIRED ?? base) : base;
      return formatMessage(pick(known, fallback), params);
    },
  };
}

/** All error texts after overrides (for the client config). */
export function errorTexts(text: TextSource): Record<string, string> {
  const out: Record<string, string> = {};
  for (const code of Object.keys(ERROR_MESSAGES)) out[code] = text.err(code, {});
  return out;
}
