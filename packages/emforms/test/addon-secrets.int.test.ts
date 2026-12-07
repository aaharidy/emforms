/**
 * Add-on Secrets on the Vault (Node, real EmDash settings encryption)
 *
 * `c.secrets` seals with the vault, migrates legacy kid 0 envelopes on first read, survives a cleared key
 * (self-heal), follows a key rotation, and returns null once both key copies are gone.
 */

/**
 * External Dependencies
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

/**
 * Internal Dependencies
 */
import type { SecretEnvelope } from '@emforms/schema';
import type { RotateStepView, VaultStatusView } from '@emforms/sdk';
import { resetVaultCache, VAULT_SETTING } from '@/integrations/vault';
import { addonSecretAad, addonSecretKey } from '@/registry';
import { createKeyRing } from '@/security';
import { createSecretStore } from '@/storage';
import { privateCall } from './admin-call';
import { TEST_SITE_KEY } from './fake-net';
import { seedContact, tokenAged } from './fixtures';
import { bootSite, type TestSite } from './harness';
import { sealLegacy } from './legacy-envelope';
import { registerSeamAddon, SEAM_ADDON_ID, unregisterSeamAddon } from './seam-addon';

let site: TestSite;
let formId: string;
const KEY = addonSecretKey(SEAM_ADDON_ID, 'apiKey');

beforeAll(async () => {
  process.env.EMDASH_ENCRYPTION_KEY = TEST_SITE_KEY;
  resetVaultCache();
  registerSeamAddon();
  site = await bootSite();
  formId = await site.run((deps) => seedContact(deps, 'secrets'));
});

afterAll(() => unregisterSeamAddon());

/** Calls the add-on route that sets (optional) and reads `apiKey`. */
async function peek(secret?: string): Promise<string | null> {
  const token = await site.run((deps) => tokenAged(deps, formId, 5_000));
  const res = await site.call(`${SEAM_ADDON_ID}/peek`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(secret ? { token, secret } : { token }),
  });
  return ((await res.json()) as { data: { secret: string | null } }).data.secret;
}

/** The stored envelope. */
function stored(): Promise<SecretEnvelope | null> {
  return site.run(async (_d, ctx) => ctx.kv.get<SecretEnvelope>(KEY));
}

/** Clears settings like the auto settings page's "Clear stored value". */
async function clear(...keys: string[]): Promise<void> {
  await site.run(async (_d, ctx) => {
    for (const k of keys) await ctx.settings.delete(k);
    return null;
  });
  resetVaultCache();
}

describe('c.secrets on the vault', () => {
  it('seals with the vault kid and never stores the plain text', async () => {
    expect(await peek('sk_example_0001')).toBe('sk_example_0001');
    const env = await stored();
    expect(env?.kid).toBe(1);
    expect(JSON.stringify(env)).not.toContain('sk_example_0001');
  });

  it('re-seals a legacy kid 0 envelope on first read, then reads the vault copy', async () => {
    await site.run(async (_d, ctx) => {
      const keys = createKeyRing(createSecretStore(ctx));
      await ctx.kv.set(KEY, await sealLegacy(keys, addonSecretAad(SEAM_ADDON_ID, 'apiKey'), 'legacy_0002'));
      return null;
    });
    expect((await stored())?.kid).toBe(0);
    expect(await peek()).toBe('legacy_0002');
    expect((await stored())?.kid).toBe(1);
    expect(await peek()).toBe('legacy_0002');
    expect(site.logs.join('\n')).not.toContain('legacy_0002');
  });

  it('keeps working after the key setting is cleared (self-heal)', async () => {
    await peek('sk_example_0003');
    await clear(VAULT_SETTING.key);
    expect(await peek()).toBe('sk_example_0003');
    const status = (await privateCall<VaultStatusView>(site, 'integrations/vault')).data;
    expect(status).toMatchObject({ state: 'healed', backupMatches: true });
  });

  it('re-seals add-on secrets during a key rotation', async () => {
    const before = (await stored())?.kid ?? 0;
    let step: RotateStepView | undefined;
    for (let i = 0; i < 5 && !step?.finished; i++) {
      step = (await privateCall<RotateStepView>(site, 'integrations/vault/rotate', {})).data;
    }
    expect(step).toMatchObject({ finished: true, kid: before + 1 });
    expect(step?.total).toBeGreaterThanOrEqual(1);
    resetVaultCache();
    expect((await stored())?.kid).toBe(before + 1);
    expect(await peek()).toBe('sk_example_0003');
  });

  it('returns null once both key copies were replaced (the add-on asks again)', async () => {
    await clear(VAULT_SETTING.key, VAULT_SETTING.backup);
    expect(await peek()).toBeNull();
    expect(await peek('sk_example_0005')).toBe('sk_example_0005');
  });
});
