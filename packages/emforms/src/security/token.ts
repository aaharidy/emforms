/**
 * Form Token (ARCHITECTURE §6.2, D32)
 *
 * `base64url(formId.rev.issuedAt.nonce) + "." + HMAC`. Proves only "this form, signed here, issued at T".
 * Many visitors may share one token (cached pages); it is never an identity.
 */

/**
 * Internal Dependencies
 */
import { b64url, fromB64urlText, randomToken, safeEqual, utf8 } from './encoding';
import type { KeyRing } from './keys';

/** A verified token. */
export interface TokenData {
  /** Form id. */
  formId: string;
  /** Revision the page showed (0 = current published). */
  rev: number;
  /** Issue time in ms. */
  issuedAt: number;
}

/** Form ids allowed inside a token (ours are `frm_<ulid>`; keep it strict). */
const FORM_ID = /^frm_[0-9A-Za-z]{1,40}$/;

/** Issues a token. DB: 0 when the key is cached. */
export async function issueToken(keys: KeyRing, formId: string, rev: number, now: number): Promise<string> {
  const body = b64url(utf8(`${formId}.${rev}.${now}.${randomToken(9)}`));
  return `${body}.${await keys.sign('hmacKey', `tok:${body}`)}`;
}

/** Verifies the signature and decodes; null when forged or malformed. DB: 0 when the key is cached. */
export async function verifyToken(keys: KeyRing, token: string): Promise<TokenData | null> {
  if (token.length > 512) return null;
  const [body, sig, extra] = token.split('.');
  if (!body || !sig || extra !== undefined) return null;
  if (!safeEqual(await keys.sign('hmacKey', `tok:${body}`), sig)) return null;
  const text = fromB64urlText(body);
  const [formId, rev, issuedAt] = text?.split('.') ?? [];
  if (!formId || !FORM_ID.test(formId)) return null;
  const r = Number(rev);
  const t = Number(issuedAt);
  if (!Number.isSafeInteger(r) || r < 0 || !Number.isSafeInteger(t) || t <= 0) return null;
  return { formId, rev: r, issuedAt: t };
}

/** True when a string looks like a form id. */
export function isFormId(value: string): boolean {
  return FORM_ID.test(value);
}
