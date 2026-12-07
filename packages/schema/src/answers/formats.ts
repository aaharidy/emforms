/**
 * Format Checks
 *
 * Pure, linear-time checks shared by answer validation and the definition schemas.
 */

/** Practical email shape: local@domain.tld, no spaces, one `@`. */
const EMAIL =
  /^[^\s@"<>()[\]\\,;:]{1,64}@(?=.{1,253}$)(?:[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?\.)+[a-zA-Z]{2,63}$/;

/** Phone as typed: optional +, digits and common separators, 6-20 digits. */
const PHONE_CHARS = /^\+?[0-9 ().\-/]{4,30}$/;

/** http(s) URL: host labels (Unicode allowed), optional port, no user info, no spaces. */
const HTTP_URL =
  /^https?:\/\/(?:[\p{L}\p{N}](?:[\p{L}\p{N}-]{0,61}[\p{L}\p{N}])?\.)*[\p{L}\p{N}](?:[\p{L}\p{N}-]{0,61}[\p{L}\p{N}])?(?::\d{1,5})?(?:[/?#]\S*)?$/iu;

/** `YYYY-MM-DD`. */
const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** `YYYY-MM-DDTHH:mm` (local time, as `<input type="datetime-local">` sends it). */
const ISO_LOCAL_DATETIME = /^(\d{4}-\d{2}-\d{2})T([01]\d|2[0-3]):([0-5]\d)$/;

/** BCP 47 language tag, simplified: `en`, `pt-BR`, `zh-Hant-TW`. */
const LANGUAGE_TAG = /^[a-zA-Z]{2,3}(?:-[a-zA-Z0-9]{2,8}){0,3}$/;

/** True for a C0 control code (or DEL) other than tab, newline and carriage return. */
function isControlCode(code: number): boolean {
  return (code < 32 && code !== 9 && code !== 10 && code !== 13) || code === 127;
}

/** Removes control characters (tab and newlines kept). */
export function stripControlChars(value: string): string {
  let out = '';
  for (let i = 0; i < value.length; i++) if (!isControlCode(value.charCodeAt(i))) out += value[i];
  return out;
}

/** True for a practical email address. */
export function isEmail(value: string): boolean {
  return value.length <= 254 && EMAIL.test(value);
}

/** True for a phone number as people type it (6-20 digits). */
export function isPhone(value: string): boolean {
  if (!PHONE_CHARS.test(value)) return false;
  const digits = value.replace(/\D/g, '').length;
  return digits >= 6 && digits <= 20;
}

/** True for an absolute http(s) URL with a host. */
export function isHttpUrl(value: string): boolean {
  return value.length <= 2048 && HTTP_URL.test(value);
}

/** True for a same-site relative path (`/thanks`, never `//host`). */
export function isRelativePath(value: string): boolean {
  return value.startsWith('/') && !value.startsWith('//') && !value.includes('\\') && !/\s/.test(value);
}

/** True for a link target allowed in inline markup: http(s), mailto or a relative path. */
export function isSafeLinkUrl(value: string): boolean {
  if (isRelativePath(value) || value.startsWith('#')) return !/\s/.test(value);
  if (value.toLowerCase().startsWith('mailto:')) return isEmail(value.slice(7).split('?')[0] ?? '');
  return isHttpUrl(value);
}

/** True for a real calendar date `YYYY-MM-DD`. */
export function isIsoDate(value: string): boolean {
  const m = ISO_DATE.exec(value);
  if (!m) return false;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  if (month < 1 || month > 12 || day < 1) return false;
  const days = [31, isLeapYear(year) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1] ?? 0;
  return day <= days;
}

/** True for `YYYY-MM-DDTHH:mm` with a real date. */
export function isIsoLocalDateTime(value: string): boolean {
  const m = ISO_LOCAL_DATETIME.exec(value);
  return m !== null && isIsoDate(m[1] ?? '');
}

/** True for a UTC timestamp like `2026-11-15T10:00:00.000Z`. */
export function isIsoTimestamp(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/.test(value)) return false;
  return isIsoDate(value.slice(0, 10)) && !Number.isNaN(Date.parse(value));
}

/** True for a simplified BCP 47 tag. */
export function isLanguageTag(value: string): boolean {
  return LANGUAGE_TAG.test(value);
}

/** True when text holds control characters (tab and newlines allowed). */
export function hasControlChars(value: string): boolean {
  for (let i = 0; i < value.length; i++) if (isControlCode(value.charCodeAt(i))) return true;
  return false;
}

/** Gregorian leap year. */
function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}
