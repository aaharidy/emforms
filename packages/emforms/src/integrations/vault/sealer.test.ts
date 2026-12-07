/**
 * Vault Sealer Tests (Node + workerd): add-on secrets on the vault, legacy kid 0, self-heal, replace, rotation
 */

/**
 * External Dependencies
 */
import { beforeEach, describe, expect, it } from 'vitest';

/**
 * Internal Dependencies
 */
import type { SecretEnvelope } from '@emforms/schema';
import { memoryConnections, memoryVaultBackend } from '../../../test/integration-fakes';
import { fixedKeyRing, sealLegacy } from '../../../test/legacy-envelope';
import { VAULT_SETTING } from './backend';
import { rotateStep } from './rotate';
import { createVaultSealer, type SealedItems } from './sealer';
import { resetVaultCache } from './vault';

const NOW = Date.parse('2026-11-15T10:00:00.000Z');
const AAD = 'emforms:addon:pro:licenceKey';

/** Log sink. */
function logSink() {
  const lines: string[] = [];
  return { lines, warn: (m: string) => lines.push(m), info: (m: string) => lines.push(m) };
}

/** A sealer over an in-memory backend. */
function setup(scope: string) {
  const mem = memoryVaultBackend(scope);
  const keys = fixedKeyRing(scope);
  const sealer = createVaultSealer(mem.backend, keys, logSink(), () => NOW);
  return { ...mem, keys, sealer };
}

/** In-memory add-on secret items. */
function memoryItems(sealer: ReturnType<typeof setup>['sealer']) {
  const rows = new Map<string, SecretEnvelope>();
  const items: SealedItems = {
    list: async () => [...rows].map(([key, env]) => ({ key, aad: AAD, env })),
    save: async (key, env) => void rows.set(key, env),
    openLegacy: (aad, env) => sealer.open(aad, env),
  };
  return { rows, items };
}

beforeEach(() => resetVaultCache());

describe('createVaultSealer', () => {
  it('seals with the live vault kid, binds the AAD and opens nothing before the first call', async () => {
    const { sealer, settings } = setup('s1');
    expect(settings.size).toBe(0);
    const env = await sealer.seal(AAD, 'key-0001');
    expect(env.kid).toBe(1);
    expect(sealer.needsReseal(env)).toBe(false);
    expect(await sealer.open(AAD, env)).toBe('key-0001');
    await expect(sealer.open('emforms:addon:other:licenceKey', env)).rejects.toMatchObject({
      code: 'VAULT_SECRET_MISMATCH',
    });
  });

  it('opens legacy kid 0 envelopes and marks them for re-sealing', async () => {
    const { sealer, keys } = setup('s2');
    const legacy = await sealLegacy(keys, AAD, 'key-0002');
    expect(sealer.needsReseal(legacy)).toBe(true);
    expect(await sealer.open(AAD, legacy)).toBe('key-0002');
    await expect(sealer.open('emforms:addon:pro:other', legacy)).rejects.toMatchObject({
      code: 'VAULT_SECRET_MISMATCH',
    });
  });

  it('still opens after the key setting is cleared (self-heal from the backup)', async () => {
    const { sealer, settings } = setup('s3');
    const env = await sealer.seal(AAD, 'key-0003');
    settings.delete(VAULT_SETTING.key);
    resetVaultCache();
    expect(await sealer.open(AAD, env)).toBe('key-0003');
    expect(settings.get(VAULT_SETTING.key)).toBe(settings.get(VAULT_SETTING.backup));
  });

  it('refuses old envelopes once both key copies were replaced', async () => {
    const { sealer, settings } = setup('s4');
    const env = await sealer.seal(AAD, 'key-0004');
    settings.delete(VAULT_SETTING.key);
    settings.delete(VAULT_SETTING.backup);
    resetVaultCache();
    await expect(sealer.open(AAD, env)).rejects.toMatchObject({ code: 'VAULT_KEY_REPLACED' });
    expect((await sealer.seal(AAD, 'again')).kid).toBe(2);
  });
});

describe('rotation with add-on secrets', () => {
  it('re-seals live and legacy add-on secrets with the next kid, then finishes', async () => {
    const { sealer, backend, keys } = setup('s5');
    const { rows, items } = memoryItems(sealer);
    rows.set('state:addonSecret:pro:a', await sealer.seal(AAD, 'live'));
    rows.set('state:addonSecret:pro:b', await sealLegacy(keys, AAD, 'old'));
    rows.set('state:addonSecret:pro:c', { kid: 9, iv: 'AAAA', ct: 'AAAA' });
    const step = await rotateStep(backend, memoryConnections(), logSink(), NOW, items);
    expect(step).toEqual({ done: 2, total: 2, finished: true, kid: 2 });
    resetVaultCache();
    expect([...rows.values()].map((e) => e.kid)).toEqual([2, 2, 9]);
    const a = rows.get('state:addonSecret:pro:a') as SecretEnvelope;
    const b = rows.get('state:addonSecret:pro:b') as SecretEnvelope;
    expect([await sealer.open(AAD, a), await sealer.open(AAD, b)]).toEqual(['live', 'old']);
  });

  it('spreads secrets over steps when the batch is full', async () => {
    const { sealer, backend } = setup('s6');
    const { rows, items } = memoryItems(sealer);
    for (let i = 0; i < 25; i++) rows.set(`state:addonSecret:pro:k${i}`, await sealer.seal(AAD, `v${i}`));
    const first = await rotateStep(backend, memoryConnections(), logSink(), NOW, items);
    expect(first).toMatchObject({ done: 20, total: 25, finished: false });
    const last = await rotateStep(backend, memoryConnections(), logSink(), NOW, items);
    expect(last).toMatchObject({ done: 25, total: 25, finished: true, kid: 2 });
  });
});
