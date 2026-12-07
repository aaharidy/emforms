/**
 * Vault Crypto
 *
 * AES-256-GCM envelopes bound to one connection id (AAD), key fingerprints and key import. Web Crypto only.
 */

/**
 * Internal Dependencies
 */
import type { SecretEnvelope } from '@emforms/schema';
import { b64url, utf8 } from '@/security';
import { VaultError } from './errors';

/** A usable data key. */
export interface DataKey {
  /** Key id (starts at 1, +1 on every rotation or replacement). */
  kid: number;
  /** AES-GCM key. */
  key: CryptoKey;
  /** Short fingerprint (HMAC of a fixed label). */
  fp: string;
}

/** Label signed for the fingerprint. */
const FP_LABEL = 'emforms:vault:fp:v1';

/** AAD of a connection's secrets. */
export function connectionAad(connectionId: string): string {
  return `emforms:conn:v1:${connectionId}`;
}

/** Decodes base64url bytes; null when malformed. */
export function fromB64url(text: string): Uint8Array<ArrayBuffer> | null {
  if (!/^[A-Za-z0-9_-]+$/.test(text)) return null;
  try {
    const std = text.replace(/-/g, '+').replace(/_/g, '/');
    const bin = atob(std + '==='.slice((std.length + 3) % 4));
    return Uint8Array.from(bin, (c) => c.charCodeAt(0));
  } catch {
    return null;
  }
}

/** 32 fresh random key bytes as base64url. */
export function newRawKey(): string {
  return b64url(crypto.getRandomValues(new Uint8Array(32)));
}

/** True when the stored value is a 32-byte base64url key. */
export function isRawKey(value: unknown): value is string {
  return typeof value === 'string' && fromB64url(value)?.byteLength === 32;
}

/** Fingerprint of a raw key (16 base64url chars of an HMAC). */
export async function fingerprint(raw: string): Promise<string> {
  const bytes = fromB64url(raw);
  if (bytes?.byteLength !== 32) throw new VaultError('VAULT_KEY_UNREADABLE');
  const hmac = await crypto.subtle.importKey('raw', bytes, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return b64url(new Uint8Array(await crypto.subtle.sign('HMAC', hmac, utf8(FP_LABEL)))).slice(0, 16);
}

/** Imports a raw key as a data key. */
export async function importDataKey(raw: string, kid: number): Promise<DataKey> {
  const bytes = fromB64url(raw);
  if (bytes?.byteLength !== 32) throw new VaultError('VAULT_KEY_UNREADABLE');
  const key = await crypto.subtle.importKey('raw', bytes, 'AES-GCM', false, ['encrypt', 'decrypt']);
  return { kid, key, fp: await fingerprint(raw) };
}

/** Encrypts text under `aad`. */
export async function sealText(dk: DataKey, aad: string, plaintext: string): Promise<SecretEnvelope> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: utf8(aad) }, dk.key, utf8(plaintext));
  return { kid: dk.kid, iv: b64url(iv), ct: b64url(new Uint8Array(ct)) };
}

/** Decrypts text under `aad`; a wrong key, id or a changed byte → `VAULT_SECRET_MISMATCH`. */
export async function openText(dk: DataKey, aad: string, env: SecretEnvelope): Promise<string> {
  if (env.kid !== dk.kid) throw new VaultError('VAULT_KEY_REPLACED');
  const iv = fromB64url(env.iv);
  const ct = fromB64url(env.ct);
  if (!iv || !ct) throw new VaultError('VAULT_SECRET_MISMATCH');
  try {
    const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv, additionalData: utf8(aad) }, dk.key, ct);
    return new TextDecoder().decode(pt);
  } catch {
    throw new VaultError('VAULT_SECRET_MISMATCH');
  }
}
