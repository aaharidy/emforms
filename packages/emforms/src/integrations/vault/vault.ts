/**
 * Vault
 *
 * Opens the data key through the guard (cached 60 s per isolate) and seals or opens connection secrets. During a
 * rotation both the live key and the next key can open envelopes.
 */

/**
 * Internal Dependencies
 */
import type { SecretEnvelope } from '@emforms/schema';
import { type NextKeyRecord, VAULT_KV, type VaultBackend } from './backend';
import { utf8 } from '@/security';
import { connectionAad, type DataKey, fromB64url, importDataKey, openText, sealText } from './crypto';
import { VaultError } from './errors';
import { type GuardLog, type GuardResult, guardKey } from './guard';

/** AAD of the sealed next key. */
export const NEXT_KEY_AAD = 'emforms:vault:next:v1';

/** Cache life. */
const TTL_MS = 60_000;

/** An open vault. */
export interface Vault {
  /** Live key id. */
  readonly kid: number;
  /** Live key fingerprint. */
  readonly fp: string;
  /** When the live key became live. */
  readonly createdAt: string;
  /** What the guard did when this vault was opened. */
  readonly event: GuardResult['event'];
  /** Pending rotation target, if any. */
  readonly next: { kid: number; fp: string } | null;
  /** True when this vault can open the envelope. */
  canOpen(env: SecretEnvelope): boolean;
  /** Seals secrets for one connection with the live key. */
  seal(connectionId: string, secrets: Record<string, string>): Promise<SecretEnvelope>;
  /** Seals secrets with the next key (rotation only). */
  sealNext(connectionId: string, secrets: Record<string, string>): Promise<SecretEnvelope>;
  /** Opens a connection's secrets; reloads once when the envelope is newer than this isolate's key. */
  open(connectionId: string, env: SecretEnvelope): Promise<Record<string, string>>;
  /** Seals text under an explicit AAD with the live key (add-on secrets). */
  sealAad(aad: string, plaintext: string): Promise<SecretEnvelope>;
  /** Seals text under an explicit AAD with the next key (rotation only). */
  sealAadNext(aad: string, plaintext: string): Promise<SecretEnvelope>;
  /** Opens text sealed under an explicit AAD; reloads once for a newer kid. */
  openAad(aad: string, env: SecretEnvelope): Promise<string>;
  /** HMAC-SHA256 with a key derived (HKDF) from the live key for one purpose, e.g. OAuth `state`. */
  mac(purpose: string, text: string): Promise<Uint8Array>;
}

/** Cached internals per site scope. */
interface Loaded {
  /** Live key. */
  live: DataKey;
  /** Next key during a rotation. */
  next: DataKey | null;
  /** Live key creation time. */
  createdAt: string;
  /** Guard event. */
  event: GuardResult['event'];
  /** HKDF base of the live key. */
  hkdf: CryptoKey;
  /** Cache expiry. */
  until: number;
}

/** Per-isolate cache. */
const cache = new Map<string, Loaded>();

/** Clears the cache (tests, rotation finish, settings saves in this isolate). */
export function resetVaultCache(): void {
  cache.clear();
}

/** Options of `openVault`. */
export interface OpenVaultOptions {
  /** Logger. */
  log: GuardLog;
  /** Current time in ms. */
  now: number;
  /** Skip the cache. */
  fresh?: boolean;
}

/** Runs the guard and imports the keys. DB: 4 (+ heal writes). */
async function load(b: VaultBackend, o: OpenVaultOptions): Promise<Loaded> {
  const g = await guardKey(b, o.log, new Date(o.now).toISOString());
  const live = await importDataKey(g.raw, g.record.kid);
  const rec = await b.kvGet<NextKeyRecord>(VAULT_KV.next);
  let next: DataKey | null = null;
  if (rec && rec.kid > live.kid && rec.env.kid === live.kid) {
    next = await importDataKey(await openText(live, NEXT_KEY_AAD, rec.env), rec.kid);
  }
  const hkdf = await crypto.subtle.importKey('raw', fromB64url(g.raw) ?? new Uint8Array(32), 'HKDF', false, [
    'deriveKey',
  ]);
  return { live, next, createdAt: g.record.createdAt, event: g.event, hkdf, until: o.now + TTL_MS };
}

/** Parses opened secrets. */
function parseSecrets(text: string): Record<string, string> {
  try {
    const v = JSON.parse(text) as unknown;
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      return Object.fromEntries(Object.entries(v).filter((e): e is [string, string] => typeof e[1] === 'string'));
    }
  } catch {
    // falls through
  }
  throw new VaultError('VAULT_SECRET_MISMATCH');
}

/** Opens the vault (creates the key on first use). DB: 0 cached, else about 5. */
export async function openVault(b: VaultBackend, o: OpenVaultOptions): Promise<Vault> {
  let l = o.fresh ? undefined : cache.get(b.scope);
  if (!l || l.until <= o.now) {
    l = await load(b, o);
    cache.set(b.scope, l);
  }
  const s = l;
  /** Key that matches an envelope's kid. */
  const keyFor = (env: SecretEnvelope) => (env.kid === s.live.kid ? s.live : env.kid === s.next?.kid ? s.next : null);
  return {
    kid: s.live.kid,
    fp: s.live.fp,
    createdAt: s.createdAt,
    event: s.event,
    next: s.next ? { kid: s.next.kid, fp: s.next.fp } : null,
    canOpen: (env) => keyFor(env) !== null,
    /** Seals with the live key. */
    seal: (id, secrets) => sealText(s.live, connectionAad(id), JSON.stringify(secrets)),
    /** Seals with the next key. */
    sealNext: (id, secrets) => {
      if (!s.next) throw new VaultError('VAULT_UNAVAILABLE');
      return sealText(s.next, connectionAad(id), JSON.stringify(secrets));
    },
    /** Opens; a newer kid triggers one fresh reload (another isolate rotated). */
    async open(id, env) {
      const key = keyFor(env);
      if (key) return parseSecrets(await openText(key, connectionAad(id), env));
      if (!o.fresh && env.kid > s.live.kid) return (await openVault(b, { ...o, fresh: true })).open(id, env);
      throw new VaultError('VAULT_KEY_REPLACED');
    },
    /** Seals text with the live key. */
    sealAad: (aad, plaintext) => sealText(s.live, aad, plaintext),
    /** Seals text with the next key. */
    sealAadNext: (aad, plaintext) => {
      if (!s.next) throw new VaultError('VAULT_UNAVAILABLE');
      return sealText(s.next, aad, plaintext);
    },
    /** Opens text; a newer kid triggers one fresh reload. */
    async openAad(aad, env) {
      const key = keyFor(env);
      if (key) return openText(key, aad, env);
      if (!o.fresh && env.kid > s.live.kid) return (await openVault(b, { ...o, fresh: true })).openAad(aad, env);
      throw new VaultError('VAULT_KEY_REPLACED');
    },
    /** Derives a purpose key and signs. */
    async mac(purpose, text) {
      const key = await crypto.subtle.deriveKey(
        { name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(0), info: utf8(`emforms:${purpose}:v1`) },
        s.hkdf,
        { name: 'HMAC', hash: 'SHA-256', length: 256 },
        false,
        ['sign'],
      );
      return new Uint8Array(await crypto.subtle.sign('HMAC', key, utf8(text)));
    },
  };
}
