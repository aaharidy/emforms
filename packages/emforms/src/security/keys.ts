/**
 * HMAC Key Ring
 *
 * Random site secrets in KV (`state:hmacKey`, `state:ipSalt`), created lazily on first use and cached per isolate.
 */

/**
 * Internal Dependencies
 */
import { STATE_KEY } from '@emforms/schema';
import type { SecretStore } from '@/engine/ports';
import { b64url, randomToken, utf8 } from './encoding';

/** Names of the core secrets. */
export type SecretName = 'hmacKey' | 'ipSalt';

/** Signs text with one secret. */
export interface KeyRing {
  /** HMAC-SHA256 of text, base64url. DB: 0 when cached, else 1–3. */
  sign(name: SecretName, text: string): Promise<string>;
  /** Raw HMAC-SHA256 bytes. */
  signBytes(name: SecretName, text: string): Promise<Uint8Array>;
}

/** Imported keys per isolate, keyed by secret value (tests may use several sites). */
const cache = new Map<string, CryptoKey>();

/** KV key of a secret. */
function kvKey(name: SecretName): string {
  return name === 'hmacKey' ? STATE_KEY.hmacKey : STATE_KEY.ipSalt;
}

/** Per-isolate raw secret cache keyed by `<scope>:<name>`, so a warm request needs no KV read. */
const rawCache = new Map<string, string>();

/** Clears the per-isolate caches (tests that swap the database). */
export function resetKeyCache(): void {
  rawCache.clear();
  cache.clear();
}

/** Reads or creates the raw secret. DB: 0 cached, 1 when present, 2–3 on first use. */
async function rawSecret(store: SecretStore, name: SecretName): Promise<string> {
  const id = `${store.scope}:${name}`;
  const known = rawCache.get(id);
  if (known) return known;
  let raw = await store.get(kvKey(name));
  if (!raw) {
    const fresh = randomToken(32);
    raw = (await store.createIfAbsent(kvKey(name), fresh)) ? fresh : ((await store.get(kvKey(name))) ?? fresh);
  }
  rawCache.set(id, raw);
  return raw;
}

/** Imports a raw secret as an HMAC key (cached per isolate). */
async function cryptoKey(raw: string): Promise<CryptoKey> {
  const hit = cache.get(raw);
  if (hit) return hit;
  const key = await crypto.subtle.importKey('raw', utf8(raw), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  cache.set(raw, key);
  return key;
}

/** Builds a key ring over a secret store. */
export function createKeyRing(store: SecretStore): KeyRing {
  return {
    /** Signs text, base64url. */
    async sign(name, text) {
      return b64url(await this.signBytes(name, text));
    },
    /** Signs text, raw bytes. */
    async signBytes(name, text) {
      const key = await cryptoKey(await rawSecret(store, name));
      return new Uint8Array(await crypto.subtle.sign('HMAC', key, utf8(text)));
    },
  };
}
