/**
 * Add-on Secrets (`c.secrets`, apiVersion 1.1)
 *
 * Envelopes live in core KV (`state:addonSecret:<addonId>:<name>`, outside the add-on's own space), sealed by the
 * SDK `SecretSealer` port with AAD `emforms:addon:<addonId>:<name>`. `createPlugin` installs the vault sealer;
 * envelopes from a retired scheme are re-sealed on first read.
 */

/**
 * EmDash / Astro Dependencies
 */
import type { PluginContext } from 'emdash';

/**
 * Internal Dependencies
 */
import type { AddonSecrets, SealedSecret, SecretSealer } from '@emforms/sdk';
import { VaultError } from '@/integrations/vault/errors';

/** A sealer, optionally able to say an envelope should be sealed again. */
export type CoreSecretSealer = SecretSealer & { needsReseal?(env: SealedSecret): boolean };

/** Builds the sealer for one request or cron run (lazy: no query until it seals or opens). */
export type SealerFactory = (ctx: PluginContext) => CoreSecretSealer;

/** Core KV prefix of add-on secrets. */
export const ADDON_SECRET_PREFIX = 'state:addonSecret:';

/** Allowed secret names. */
const NAME_PATTERN = /^[A-Za-z][A-Za-z0-9_]{0,31}$/;

/** Max plain text length of one secret. */
const MAX_SECRET_CHARS = 4096;

/** Used until `createPlugin` installs the vault: every call fails closed. */
const unavailable: SealerFactory = () => ({
  /** Refuses. */
  seal: () => Promise.reject(new VaultError('VAULT_UNAVAILABLE')),
  /** Refuses. */
  open: () => Promise.reject(new VaultError('VAULT_UNAVAILABLE')),
});

let factory: SealerFactory = unavailable;

/** Installs the sealer (the vault, once at `createPlugin`); `null` uninstalls it (tests). */
export function setSecretSealer(next: SealerFactory | null): void {
  factory = next ?? unavailable;
}

/** AAD of one add-on secret. */
export function addonSecretAad(addonId: string, name: string): string {
  return `emforms:addon:${addonId}:${name}`;
}

/** Core KV key of one add-on secret. */
export function addonSecretKey(addonId: string, name: string): string {
  return `${ADDON_SECRET_PREFIX}${addonId}:${name}`;
}

/** Throws `RangeError` for a bad name. */
function checkName(name: string): void {
  if (!NAME_PATTERN.test(name)) throw new RangeError('Secret names match ^[A-Za-z][A-Za-z0-9_]{0,31}$');
}

/** Builds `c.secrets` for one add-on. DB: get 1 KV read (+1 write on re-seal), set 1, delete 1 (+ key reads cold). */
export function createAddonSecrets(ctx: PluginContext, addonId: string): AddonSecrets {
  let sealer: CoreSecretSealer | null = null;
  /** The sealer, built on first use. */
  const seal = () => {
    sealer ??= factory(ctx);
    return sealer;
  };
  /** Seals again with the current scheme; a failure keeps the old envelope (it still opens). */
  async function reseal(key: string, aad: string, text: string): Promise<void> {
    try {
      await ctx.kv.set(key, await seal().seal(aad, text));
      ctx.log.info('add-on secret re-sealed', { addonId, code: 'SECRET_RESEALED' });
    } catch {
      ctx.log.warn('add-on secret re-seal failed', { addonId, code: 'SECRET_RESEAL_FAILED' });
    }
  }
  return {
    /** Opens one secret; null when missing or unreadable (logged with ids only). */
    async get(name) {
      checkName(name);
      const key = addonSecretKey(addonId, name);
      const aad = addonSecretAad(addonId, name);
      const env = await ctx.kv.get<SealedSecret>(key);
      if (!env) return null;
      let text: string;
      try {
        text = await seal().open(aad, env);
      } catch {
        ctx.log.warn('add-on secret unreadable', { addonId, code: 'SECRET_UNREADABLE' });
        return null;
      }
      if (seal().needsReseal?.(env)) await reseal(key, aad, text);
      return text;
    },
    /** Seals and stores one secret. */
    async set(name, value) {
      checkName(name);
      if (value.length > MAX_SECRET_CHARS) throw new RangeError('Secret is too long');
      const env = await seal().seal(addonSecretAad(addonId, name), value);
      await ctx.kv.set(addonSecretKey(addonId, name), env);
    },
    /** Removes one secret. */
    async delete(name) {
      checkName(name);
      return ctx.kv.delete(addonSecretKey(addonId, name));
    },
  };
}
