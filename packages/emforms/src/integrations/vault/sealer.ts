/**
 * Vault Sealer for Add-on Secrets
 *
 * Implements the SDK `SecretSealer` port (`c.secrets`) on the vault: same key guard, self-heal and rotation as the
 * connections. Opens legacy kid 0 envelopes so `c.secrets` can re-seal them on first read.
 */

/**
 * EmDash / Astro Dependencies
 */
import type { KVAccess, PluginContext } from 'emdash';

/**
 * Internal Dependencies
 */
import type { SecretEnvelope } from '@emforms/schema';
import type { SealedSecret, SecretSealer } from '@emforms/sdk';
import { ADDON_SECRET_PREFIX, addonSecretAad } from '@/registry/secrets';
import { createKeyRing, type KeyRing } from '@/security';
import { createSecretStore } from '@/storage';
import { createVaultBackend, type VaultBackend } from './backend';
import type { GuardLog } from './guard';
import { LEGACY_KID, openLegacy } from './legacy';
import { openVault } from './vault';

/** A sealer that can tell when a stored envelope should be sealed again. */
export interface CoreSealer extends SecretSealer {
  /** True when `env` was sealed by a retired scheme and should be re-sealed after a successful open. */
  needsReseal(env: SealedSecret): boolean;
}

/** One sealed value outside the connections collection (rotation input). */
export interface SealedItem {
  /** KV key. */
  key: string;
  /** AAD it is bound to. */
  aad: string;
  /** Stored envelope. */
  env: SecretEnvelope;
}

/** Sealed values the rotation re-encrypts besides connections. */
export interface SealedItems {
  /** Every item. DB: 1. */
  list(): Promise<SealedItem[]>;
  /** Writes a re-sealed envelope. DB: 1. */
  save(key: string, env: SecretEnvelope): Promise<void>;
  /** Opens a legacy kid 0 envelope. */
  openLegacy(aad: string, env: SecretEnvelope): Promise<string>;
}

/** Builds the sealer over a vault backend; the vault opens on the first seal or open, never before. */
export function createVaultSealer(b: VaultBackend, legacy: KeyRing, log: GuardLog, now: () => number): CoreSealer {
  /** Opens the vault (cached 60 s per isolate). */
  const vault = () => openVault(b, { log, now: now() });
  return {
    /** Seals with the live vault key. DB: 0 warm, about 5 cold. */
    seal: async (aad, plaintext) => (await vault()).sealAad(aad, plaintext),
    /** Opens with the vault, or with the legacy key for kid 0. */
    open: async (aad, sealed) => {
      if (sealed.kid === LEGACY_KID) return openLegacy(legacy, aad, sealed);
      return (await vault()).openAad(aad, sealed);
    },
    /** Kid 0 envelopes move to the vault on first read. */
    needsReseal: (env) => env.kid === LEGACY_KID,
  };
}

/** The vault sealer for one request or cron run (installed with `setSecretSealer` at `createPlugin`). */
export function vaultSealerFor(ctx: PluginContext): CoreSealer {
  return createVaultSealer(
    createVaultBackend(ctx.settings, ctx.kv),
    createKeyRing(createSecretStore(ctx)),
    ctx.log,
    Date.now,
  );
}

/** True when a KV value looks like an envelope. */
function isEnvelope(v: unknown): v is SecretEnvelope {
  const e = v as Partial<SecretEnvelope> | null;
  return !!e && typeof e.kid === 'number' && typeof e.iv === 'string' && typeof e.ct === 'string';
}

/** Add-on secrets in core KV (`state:addonSecret:<addonId>:<name>`) as rotation items. */
export function addonSecretItems(kv: KVAccess, legacy: KeyRing): SealedItems {
  return {
    /** Lists every add-on secret envelope. DB: 1. */
    async list() {
      const rows = await kv.list(ADDON_SECRET_PREFIX);
      const items: SealedItem[] = [];
      for (const row of rows) {
        const [addonId, name] = row.key.slice(ADDON_SECRET_PREFIX.length).split(':');
        if (addonId && name && isEnvelope(row.value)) {
          items.push({ key: row.key, aad: addonSecretAad(addonId, name), env: row.value });
        }
      }
      return items;
    },
    /** DB: 1. */
    save: (key, env) => kv.set(key, env),
    /** Opens kid 0 with the legacy key. */
    openLegacy: (aad, env) => openLegacy(legacy, aad, env),
  };
}
