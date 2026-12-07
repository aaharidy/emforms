/**
 * Ids, Draft Refs and IP Hashes
 *
 * Entry ids per ARCHITECTURE §6.2: JS = HMAC of the client `idemKey`, no-JS = new ULID. Never from the token.
 */

/**
 * External Dependencies
 */
import { decodeTime, ulid } from 'ulidx';

/**
 * Internal Dependencies
 */
import { DOC_ID_PREFIX } from '@emforms/schema';
import { base32, safeEqual } from './encoding';
import type { KeyRing } from './keys';

/** Client idempotency keys we accept (a UUID or similar random text). */
const IDEM_KEY = /^[A-Za-z0-9_-]{16,64}$/;

/** True when the idemKey is well formed. */
export function isIdemKey(value: string): boolean {
  return IDEM_KEY.test(value);
}

/** JS-path entry id: `ent_` + base32(HMAC(formId|idemKey))[0..26]. DB: 0 when the key is cached. */
export async function jsEntryId(keys: KeyRing, formId: string, idemKey: string): Promise<string> {
  const mac = await keys.signBytes('hmacKey', `ent:${formId}|${idemKey}`);
  return `${DOC_ID_PREFIX.entry}${base32(mac).slice(0, 26)}`;
}

/** No-JS entry id: `ent_<ulid>`. */
export function newEntryId(now: number): string {
  return `${DOC_ID_PREFIX.entry}${ulid(now)}`;
}

/** New pending upload id: `upl_<ulid>` (the ULID time gives the KV day bucket). */
export function newUploadId(now: number): string {
  return `${DOC_ID_PREFIX.upload}${ulid(now)}`;
}

/** New draft id (a bare ULID; its time gives the KV hour bucket). */
export function newDraftId(now: number): string {
  return ulid(now);
}

/** Time encoded in a ULID-based id (`upl_<ulid>` or a bare ULID); null when malformed. */
export function idTime(id: string): number | null {
  const raw = id.startsWith(DOC_ID_PREFIX.upload) ? id.slice(DOC_ID_PREFIX.upload.length) : id;
  if (!/^[0-9A-HJKMNP-TV-Z]{26}$/.test(raw)) return null;
  try {
    return decodeTime(raw);
  } catch {
    return null;
  }
}

/** Signed draft ref for `emf_d`: `<draftId>.<sig>`. */
export async function signDraftRef(keys: KeyRing, draftId: string): Promise<string> {
  return `${draftId}.${(await keys.sign('hmacKey', `drf:${draftId}`)).slice(0, 22)}`;
}

/** Returns the draft id of a valid ref, else null. */
export async function readDraftRef(keys: KeyRing, ref: string): Promise<string | null> {
  const [id, sig, extra] = ref.split('.');
  if (!id || !sig || extra !== undefined || idTime(id) === null) return null;
  const want = (await keys.sign('hmacKey', `drf:${id}`)).slice(0, 22);
  return safeEqual(want, sig) ? id : null;
}

/** How long a no-JS ending may show the visitor's own answers (recall) after the send. */
export const DONE_RECALL_MS = 10 * 60_000;

/** Signed ref for `emf_r` (no-JS ending recall): `<entryId>.<sig>`; no-JS entry ids carry their ULID time. */
export async function signDoneRef(keys: KeyRing, entryId: string): Promise<string> {
  return `${entryId}.${(await keys.sign('hmacKey', `done:${entryId}`)).slice(0, 22)}`;
}

/** Entry id of a valid `emf_r` ref younger than 10 minutes, else null. DB: 0 (key cached). */
export async function readDoneRef(keys: KeyRing, ref: string, now: number): Promise<string | null> {
  const [id, sig, extra] = ref.split('.');
  if (!id?.startsWith(DOC_ID_PREFIX.entry) || !sig || extra !== undefined) return null;
  const at = idTime(id.slice(DOC_ID_PREFIX.entry.length));
  if (at === null || now - at > DONE_RECALL_MS || at - now > 60_000) return null;
  const want = (await keys.sign('hmacKey', `done:${id}`)).slice(0, 22);
  return safeEqual(want, sig) ? id : null;
}

/** Salted IP hash for rate-limit keys; null when the IP is unknown. Never stored in entries. */
export async function ipHash(keys: KeyRing, ip: string | null): Promise<string | null> {
  if (!ip) return null;
  return (await keys.sign('ipSalt', ip)).slice(0, 16);
}
