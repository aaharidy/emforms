/**
 * Id Helpers (stand-in for `newFieldId()` from `@emforms/schema` until the schema lane ships it)
 */

/** Base32 alphabet for ids. */
const ALPHABET = 'abcdefghijklmnopqrstuvwxyz234567';

/** Random base32 string. */
function random(length: number): string {
  const bytes = crypto.getRandomValues(new Uint8Array(length));
  return Array.from(bytes, (b) => ALPHABET[b % 32]).join('');
}

/** New field id: `q_` + 8 base32 chars. */
export function newFieldId(): string {
  return `q_${random(8)}`;
}

/** New option id: `o_` + 6 base32 chars. */
export function newOptionId(): string {
  return `o_${random(6)}`;
}

/** New logic rule id. */
export function newRuleId(): string {
  return `r_${random(6)}`;
}

/** New ending id. */
export function newEndingId(): string {
  return `e_${random(6)}`;
}
