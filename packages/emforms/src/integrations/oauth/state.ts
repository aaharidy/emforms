/**
 * OAuth State + PKCE
 *
 * `state = b64url(json{ n, u, e }) + "." + b64url(HMAC)`, HMAC key derived (HKDF) from the vault key; 10-minute
 * life. PKCE S256. Single-use KV records via `getVersioned` + `compareAndDelete`.
 */

/**
 * EmDash / Astro Dependencies
 */
import type { KVAccess } from 'emdash';

/**
 * Internal Dependencies
 */
import type { Vault } from '@/integrations/vault';
import { b64url, fromB64urlText, randomToken, safeEqual, utf8 } from '@/security';

/** Signed state payload. */
export interface StatePayload {
  /** Nonce (KV key part). */
  n: string;
  /** Admin user id that started the flow. */
  u: string;
  /** Expiry, unix seconds. */
  e: number;
}

/** State check failures. */
export type StateError = 'STATE_MALFORMED' | 'STATE_BAD_SIG' | 'STATE_EXPIRED';

/** MAC purpose of the state. */
const PURPOSE = 'oauth-state';

/** Signs a state payload. */
export async function signState(vault: Vault, p: StatePayload): Promise<string> {
  const body = b64url(utf8(JSON.stringify(p)));
  return `${body}.${b64url(await vault.mac(PURPOSE, body))}`;
}

/** Verifies the signature (constant-time compare) and expiry. */
export async function verifyState(vault: Vault, token: string, nowSec: number): Promise<StatePayload | StateError> {
  const [body, sig, extra] = token.split('.');
  if (!body || !sig || extra !== undefined) return 'STATE_MALFORMED';
  const json = fromB64urlText(body);
  if (!json) return 'STATE_MALFORMED';
  let payload: StatePayload;
  try {
    payload = JSON.parse(json) as StatePayload;
  } catch {
    return 'STATE_MALFORMED';
  }
  if (!safeEqual(b64url(await vault.mac(PURPOSE, body)), sig)) return 'STATE_BAD_SIG';
  if (typeof payload.e !== 'number' || payload.e < nowSec) return 'STATE_EXPIRED';
  if (typeof payload.n !== 'string' || typeof payload.u !== 'string') return 'STATE_MALFORMED';
  return payload;
}

/** A PKCE pair (S256). */
export async function pkcePair(): Promise<{ verifier: string; challenge: string }> {
  const verifier = randomToken(32);
  const digest = await crypto.subtle.digest('SHA-256', utf8(verifier));
  return { verifier, challenge: b64url(new Uint8Array(digest)) };
}

/** Takes a KV record once: a second reader gets null. DB: 2. */
export async function takeOnce<T>(kv: KVAccess, key: string): Promise<T | null> {
  const rec = await kv.getVersioned<T>(key);
  if (!rec) return null;
  const del = await kv.compareAndDelete(key, rec.revision);
  return del.applied ? rec.value : null;
}
