/**
 * Security Tests: token, ids, draft refs, IP hash (Node + workerd)
 */

/**
 * External Dependencies
 */
import { describe, expect, it } from 'vitest';

/**
 * Internal Dependencies
 */
import type { SecretStore } from '@/engine/ports';
import { b64url, base32, fromB64urlText, utf8 } from './encoding';
import { idTime, ipHash, jsEntryId, newEntryId, newUploadId, readDraftRef, signDraftRef } from './ids';
import { createKeyRing } from './keys';
import { issueToken, verifyToken } from './token';

/** In-memory secret store. */
function store(scope: string): SecretStore & { writes: number } {
  const map = new Map<string, string>();
  return {
    scope,
    writes: 0,
    get: async (k) => map.get(k) ?? null,
    /** Creates once. */
    async createIfAbsent(k, v) {
      if (map.has(k)) return false;
      map.set(k, v);
      this.writes += 1;
      return true;
    },
  };
}

describe('token', () => {
  it('round-trips and is shareable between visitors', async () => {
    const keys = createKeyRing(store('t1'));
    const t = await issueToken(keys, 'frm_01ABCDEF', 3, 1_700_000_000_000);
    expect(await verifyToken(keys, t)).toEqual({ formId: 'frm_01ABCDEF', rev: 3, issuedAt: 1_700_000_000_000 });
  });

  it('refuses forged, malformed and foreign-site tokens', async () => {
    const keys = createKeyRing(store('t2'));
    const other = createKeyRing(store('t3'));
    const t = await issueToken(keys, 'frm_01ABCDEF', 1, 1_700_000_000_000);
    const [body] = t.split('.');
    expect(await verifyToken(keys, `${body}.AAAA`)).toBeNull();
    expect(await verifyToken(other, t)).toBeNull();
    expect(await verifyToken(keys, 'x')).toBeNull();
    expect(await verifyToken(keys, `${b64url(utf8('evil.1.2.3'))}.x`)).toBeNull();
  });

  it('creates the HMAC key once per site', async () => {
    const s = store('t4');
    const keys = createKeyRing(s);
    await keys.sign('hmacKey', 'a');
    await keys.sign('hmacKey', 'b');
    expect(s.writes).toBe(1);
  });
});

describe('ids', () => {
  it('derives the same JS entry id for the same idemKey and a different one otherwise', async () => {
    const keys = createKeyRing(store('i1'));
    const a = await jsEntryId(keys, 'frm_1', 'idem-0123456789abcdef');
    expect(a).toMatch(/^ent_[0-9A-Z]{26}$/);
    expect(await jsEntryId(keys, 'frm_1', 'idem-0123456789abcdef')).toBe(a);
    expect(await jsEntryId(keys, 'frm_1', 'idem-fedcba9876543210')).not.toBe(a);
  });

  it('gives no-JS entries a fresh ULID and uploads a time-carrying id', () => {
    expect(newEntryId(1)).not.toBe(newEntryId(1));
    expect(idTime(newUploadId(1_700_000_000_000))).toBe(1_700_000_000_000);
    expect(idTime('upl_bad')).toBeNull();
  });

  it('signs draft refs and refuses tampered ones', async () => {
    const keys = createKeyRing(store('i2'));
    const id = '01HZZZZZZZZZZZZZZZZZZZZZZZ';
    const ref = await signDraftRef(keys, id);
    expect(await readDraftRef(keys, ref)).toBe(id);
    expect(await readDraftRef(keys, `${ref}x`)).toBeNull();
  });

  it('skips the IP hash when the IP is unknown', async () => {
    const keys = createKeyRing(store('i3'));
    expect(await ipHash(keys, null)).toBeNull();
    expect(await ipHash(keys, '203.0.113.7')).toHaveLength(16);
  });
});

describe('encoding', () => {
  it('encodes base32 and decodes base64url text', () => {
    expect(base32(new Uint8Array([0, 0, 0, 0, 0]))).toBe('00000000');
    expect(fromB64urlText(b64url(utf8('héllo')))).toBe('héllo');
    expect(fromB64urlText('***')).toBeNull();
  });
});
