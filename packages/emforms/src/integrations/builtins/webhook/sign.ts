/**
 * Standard Webhooks Signing
 *
 * `webhook-signature: v1,<base64 HMAC-SHA256(secret, "<id>.<timestamp>.<body>")>`; the secret is `whsec_<base64>`.
 * https://www.standardwebhooks.com/
 */

/**
 * Internal Dependencies
 */
import { safeEqual, utf8 } from '@/security';

/** Prefix of generated signing secrets. */
export const SECRET_PREFIX = 'whsec_';

/** Standard base64 of bytes. */
function b64(bytes: Uint8Array): string {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s);
}

/** Key bytes of a `whsec_` secret; null when malformed. */
function secretBytes(secret: string): Uint8Array<ArrayBuffer> | null {
  const body = secret.startsWith(SECRET_PREFIX) ? secret.slice(SECRET_PREFIX.length) : secret;
  try {
    const bin = atob(body);
    return bin.length >= 16 ? Uint8Array.from(bin, (c) => c.charCodeAt(0)) : null;
  } catch {
    return null;
  }
}

/** A new random signing secret. */
export function newSigningSecret(prefix = SECRET_PREFIX, bytes = 24): string {
  return prefix + b64(crypto.getRandomValues(new Uint8Array(bytes)));
}

/** Signs one delivery; returns the `webhook-signature` header value, or null for a bad secret. */
export async function signWebhook(secret: string, id: string, timestamp: number, body: string): Promise<string | null> {
  const key = secretBytes(secret);
  if (!key) return null;
  const hmac = await crypto.subtle.importKey('raw', key, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', hmac, utf8(`${id}.${timestamp}.${body}`));
  return `v1,${b64(new Uint8Array(sig))}`;
}

/** Checks a received signature header (any `v1,` entry may match); for receivers and tests. */
export async function verifyWebhook(
  secret: string,
  headers: { id: string; timestamp: string; signature: string },
  body: string,
): Promise<boolean> {
  const expected = await signWebhook(secret, headers.id, Number(headers.timestamp), body);
  if (!expected) return false;
  return headers.signature.split(' ').some((part) => safeEqual(part, expected));
}
