/**
 * Required Messages
 *
 * "Answer this question." for every empty field read the same for an email box and a list of roles. Each core type
 * gets a message that says what to do. Shared by the renderer (no-JS drafts) and the client.
 */

/** Specific `REQUIRED_*` code per core type; other types keep `REQUIRED`. */
const BY_TYPE: Readonly<Record<string, string>> = {
  'core/short_text': 'REQUIRED_TEXT',
  'core/long_text': 'REQUIRED_TEXT',
  'core/email': 'REQUIRED_EMAIL',
  'core/phone': 'REQUIRED_PHONE',
  'core/url': 'REQUIRED_URL',
  'core/number': 'REQUIRED_NUMBER',
  'core/date': 'REQUIRED_DATE',
  'core/choice': 'REQUIRED_CHOICE',
  'core/yes_no': 'REQUIRED_CHOICE',
  'core/rating': 'REQUIRED_SCORE',
  'core/nps': 'REQUIRED_SCORE',
  'core/scale': 'REQUIRED_SCORE',
  'core/file': 'REQUIRED_FILE',
  'core/consent': 'CONSENT_REQUIRED',
};

/** The code to show for `code` on a field: `REQUIRED` becomes the type's own message. */
export function fieldErrorCode(code: string, type: string, settings?: object): string {
  if (code !== 'REQUIRED') return code;
  if (type === 'core/choice' && (settings as { multiple?: boolean } | undefined)?.multiple) return 'REQUIRED_MULTI';
  return BY_TYPE[type] ?? code;
}

/** One error-summary line: "Label: message", without the colon after a label that ends in punctuation. */
export function summaryLine(label: string, text: string): string {
  const clean = label.trim();
  return /[?!.:…]$/.test(clean) ? `${clean} ${text}` : `${clean}: ${text}`;
}
