/**
 * Vault Backend
 *
 * The two declared secret settings (`vault.key`, `vault.backup`) and the vault KV keys, behind a small port so the
 * key guard runs in unit tests on Node and workerd.
 */

/**
 * EmDash / Astro Dependencies
 */
import type { KVAccess, SettingsAccess } from 'emdash';

/**
 * Internal Dependencies
 */
import { type SecretEnvelope, STATE_KEY } from '@emforms/schema';
import { fromSettingError } from './errors';

/** Declared secret settings (encrypted by EmDash with `EMDASH_ENCRYPTION_KEY`). */
export const VAULT_SETTING = { key: 'vault.key', backup: 'vault.backup' } as const;

/** Vault KV keys. */
export const VAULT_KV = {
  /** `{ kid, fp, createdAt }` of the live key. */
  fingerprint: STATE_KEY.vaultFingerprint,
  /** ISO time the key was restored from its backup (one-time admin notice). */
  healed: 'vault:healed',
  /** Pending rotation: next key sealed under the current key. */
  next: 'vault:next',
} as const;

/** Stored fingerprint record. */
export interface FingerprintRecord {
  /** Key id. */
  kid: number;
  /** Fingerprint of the key. */
  fp: string;
  /** When this key became live. */
  createdAt: string;
}

/** Pending rotation: the next key sealed under the live key (AAD `emforms:vault:next:v1`). */
export interface NextKeyRecord {
  /** Key id the rotation moves to. */
  kid: number;
  /** Fingerprint of the next key (not secret). */
  fp: string;
  /** Sealed next key. */
  env: SecretEnvelope;
  /** Started at. */
  createdAt: string;
}

/** Storage the vault needs. */
export interface VaultBackend {
  /** Isolate cache scope (one per site). */
  readonly scope: string;
  /** Reads a vault setting; EmDash key errors become `VaultError`s. */
  getSetting(key: string): Promise<string | null>;
  /** Writes a vault setting. */
  setSetting(key: string, value: string): Promise<void>;
  /** Creates a vault setting only when absent; true when this call wrote it. */
  createSetting(key: string, value: string): Promise<boolean>;
  /** Reads a vault KV value. */
  kvGet<T>(key: string): Promise<T | null>;
  /** Writes a vault KV value. */
  kvSet(key: string, value: unknown): Promise<void>;
  /** Creates a vault KV value only when absent. */
  kvCreate(key: string, value: unknown): Promise<boolean>;
  /** Deletes a vault KV value. */
  kvDelete(key: string): Promise<void>;
}

/** Rethrows EmDash settings errors as vault errors. */
function mapped(error: unknown): never {
  throw fromSettingError(error) ?? error;
}

/** Builds the backend over EmDash `ctx.settings` + `ctx.kv`. */
export function createVaultBackend(settings: SettingsAccess, kv: KVAccess, scope = 'emforms'): VaultBackend {
  return {
    scope,
    /** Reads one setting. DB: 1. */
    getSetting: async (key) => {
      try {
        const v = await settings.get<unknown>(key);
        return typeof v === 'string' && v ? v : null;
      } catch (error) {
        return mapped(error);
      }
    },
    /** Writes one setting. DB: 1. */
    setSetting: async (key, value) => {
      try {
        await settings.set(key, value);
      } catch (error) {
        mapped(error);
      }
    },
    /** Creates once. DB: 1. */
    createSetting: async (key, value) => {
      try {
        return (await settings.compareAndSet(key, null, value)).applied;
      } catch (error) {
        return mapped(error);
      }
    },
    /** DB: 1. */
    kvGet: (key) => kv.get(key),
    /** DB: 1. */
    kvSet: (key, value) => kv.set(key, value),
    /** DB: 1. */
    kvCreate: async (key, value) => (await kv.compareAndSet(key, null, value)).applied,
    /** DB: 1. */
    kvDelete: async (key) => {
      await kv.delete(key);
    },
  };
}
