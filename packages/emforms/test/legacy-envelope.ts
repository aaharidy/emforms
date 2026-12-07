/**
 * Legacy Envelope Fixture
 *
 * Seals text exactly like the removed interim add-on sealer (kid 0), so tests can prove the vault migrates it.
 */

/**
 * Internal Dependencies
 */
import type { SecretEnvelope } from '@emforms/schema';
import { b64url, createKeyRing, type KeyRing, utf8 } from '@/security';

/** Seals `text` under `aad` with the interim scheme (key = HMAC of a fixed label with the site HMAC key). */
export async function sealLegacy(keys: KeyRing, aad: string, text: string): Promise<SecretEnvelope> {
  const raw = await keys.signBytes('hmacKey', 'emforms:addon-sealer:v0');
  const key = await crypto.subtle.importKey('raw', new Uint8Array(raw), 'AES-GCM', false, ['encrypt']);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: utf8(aad) }, key, utf8(text));
  return { kid: 0, iv: b64url(iv), ct: b64url(new Uint8Array(ct)) };
}

/** A key ring over a fixed HMAC key (unit tests). */
export function fixedKeyRing(scope: string): KeyRing {
  return createKeyRing({ scope, get: async () => 'k'.repeat(43), createIfAbsent: async () => false });
}
