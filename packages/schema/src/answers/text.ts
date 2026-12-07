/**
 * Text Answers: short_text, long_text, email, phone, url, hidden
 */

/**
 * Internal Dependencies
 */
import type { HiddenSettings } from '../fields/hidden';
import type { LongTextSettings } from '../fields/long-text';
import { SHORT_TEXT_DEFAULT_MAX } from '../fields/catalog';
import type { ShortTextSettings } from '../fields/short-text';
import { MAX_EMAIL_CHARS, MAX_LONG_TEXT_CHARS, MAX_SHORT_TEXT_CHARS } from '../limits';
import type { Field } from '../types/field';
import { isEmail, isHttpUrl, isPhone, stripControlChars } from './formats';
import { type AnswerResult, failAnswer, isBlank, okAnswer, single } from './result';

/** Raw value as one cleaned string, `null` when empty, `undefined` when not text. */
export function cleanText(raw: unknown, multiline: boolean): string | null | undefined {
  const v = single(raw);
  if (isBlank(v)) return null;
  if (typeof v !== 'string' && typeof v !== 'number') return undefined;
  let text = stripControlChars(String(v)).replace(/\r\n?/g, '\n');
  if (!multiline) text = text.replace(/[\n\t]+/g, ' ');
  text = text.trim();
  return text === '' ? null : text;
}

/** Checks length against min/max. */
function lengthResult(text: string, min: number | undefined, max: number): AnswerResult {
  if (text.length > max) return failAnswer('TOO_LONG');
  if (min !== undefined && text.length < min) return failAnswer('TOO_SHORT');
  return okAnswer(text);
}

/** `core/short_text`. */
export function validateShortText(field: Field, raw: unknown): AnswerResult {
  const s = field.settings as Partial<ShortTextSettings>;
  const text = cleanText(raw, false);
  if (text === undefined) return failAnswer('INVALID_TYPE');
  if (text === null) return okAnswer(null);
  return lengthResult(text, s.minLength, Math.min(s.maxLength ?? SHORT_TEXT_DEFAULT_MAX, MAX_SHORT_TEXT_CHARS));
}

/** `core/long_text`. */
export function validateLongText(field: Field, raw: unknown): AnswerResult {
  const s = field.settings as Partial<LongTextSettings>;
  const text = cleanText(raw, true);
  if (text === undefined) return failAnswer('INVALID_TYPE');
  if (text === null) return okAnswer(null);
  return lengthResult(text, undefined, Math.min(s.maxLength ?? MAX_LONG_TEXT_CHARS, MAX_LONG_TEXT_CHARS));
}

/** Lower-cases the domain part only (the local part may be case-sensitive). */
export function normalizeEmail(email: string): string {
  const at = email.lastIndexOf('@');
  return at < 0 ? email : `${email.slice(0, at)}@${email.slice(at + 1).toLowerCase()}`;
}

/** `core/email`. */
export function validateEmail(_field: Field, raw: unknown): AnswerResult {
  const text = cleanText(raw, false);
  if (text === undefined) return failAnswer('INVALID_TYPE');
  if (text === null) return okAnswer(null);
  if (text.length > MAX_EMAIL_CHARS || !isEmail(text)) return failAnswer('INVALID_EMAIL');
  return okAnswer(normalizeEmail(text));
}

/** `core/phone`. */
export function validatePhone(_field: Field, raw: unknown): AnswerResult {
  const text = cleanText(raw, false);
  if (text === undefined) return failAnswer('INVALID_TYPE');
  if (text === null) return okAnswer(null);
  return isPhone(text) ? okAnswer(text) : failAnswer('INVALID_PHONE');
}

/** `core/url`: `example.test/page` becomes `https://example.test/page`. */
export function validateUrl(_field: Field, raw: unknown): AnswerResult {
  const text = cleanText(raw, false);
  if (text === undefined) return failAnswer('INVALID_TYPE');
  if (text === null) return okAnswer(null);
  const withScheme = /^[a-z][a-z0-9+.-]*:/i.test(text) ? text : `https://${text}`;
  return isHttpUrl(withScheme) ? okAnswer(withScheme) : failAnswer('INVALID_URL');
}

/** `core/hidden`: a static value always comes from the definition; a query value is kept as text. */
export function validateHidden(field: Field, raw: unknown): AnswerResult {
  const s = field.settings as Partial<HiddenSettings>;
  if (s.source === 'static') return okAnswer(s.defaultValue ?? null);
  const text = cleanText(raw, false);
  if (text === undefined) return okAnswer(null);
  return okAnswer(text === null ? (s.defaultValue ?? null) : text.slice(0, MAX_SHORT_TEXT_CHARS));
}
