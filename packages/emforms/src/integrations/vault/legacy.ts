/**
 * Legacy Add-on Envelopes (kid 0)
 *
 * Opens envelopes sealed by the removed interim sealer (AES-256-GCM, key = HMAC of a fixed label with the site
 * HMAC key), so `c.secrets` can re-seal them with the vault on first read. Open only: nothing seals with kid 0.
 */

/**
 * Internal Dependencies
 */
import type { SecretEnvelope } from '@emforms/schema';
import { type KeyRing, utf8 } from '@/security';
import { fromB64url } from './crypto';
import { VaultError } from './errors';

/** Key id of envelopes sealed by the interim sealer. */
export const LEGACY_KID = 0;

/** Derivation label the interim sealer used. */
const LABEL = 'emforms:addon-sealer:v0';

/** Opens a kid 0 envelope; a wrong AAD, key or kid → `VAULT_SECRET_MISMATCH`. DB: 0 warm, else 1–3. */
export async function openLegacy(keys: KeyRing, aad: string, env: SecretEnvelope): Promise<string> {
  const iv = fromB64url(env.iv);
  const ct = fromB64url(env.ct);
  if (env.kid !== LEGACY_KID || !iv || !ct) throw new VaultError('VAULT_SECRET_MISMATCH');
  try {
    const raw = await keys.signBytes('hmacKey', LABEL);
    const key = await crypto.subtle.importKey('raw', new Uint8Array(raw), 'AES-GCM', false, ['decrypt']);
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv, additionalData: utf8(aad) }, key, ct);
    return new TextDecoder().decode(plain);
  } catch {
    throw new VaultError('VAULT_SECRET_MISMATCH');
  }
}
