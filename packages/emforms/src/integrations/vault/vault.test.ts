/**
 * Vault Tests (Node + workerd): envelopes, key guard, self-heal, replacement, rotation
 */

/**
 * External Dependencies
 */
import { beforeEach, describe, expect, it } from 'vitest';

/**
 * Internal Dependencies
 */
import { connectionDoc, memoryConnections, memoryVaultBackend } from '../../../test/integration-fakes';
import { type NextKeyRecord, VAULT_KV, VAULT_SETTING } from './backend';
import { importDataKey, openText } from './crypto';
import { fromSettingError, VaultError } from './errors';
import { rotateStep } from './rotate';
import { NEXT_KEY_AAD, openVault, resetVaultCache } from './vault';

/** In-memory backend. */
function memoryBackend(scope = 'test') {
  const { backend: b, settings, kv } = memoryVaultBackend(scope);
  return { b, settings, kv };
}

/** Collects warnings. */
function logSink() {
  const lines: string[] = [];
  return { lines, warn: (m: string) => lines.push(m), info: (m: string) => lines.push(m) };
}

/** Shared fakes. */
const memoryRepo = memoryConnections;
const conn = (secrets: Parameters<typeof connectionDoc>[0]) => connectionDoc(secrets);

const NOW = Date.parse('2026-11-15T10:00:00.000Z');

beforeEach(() => resetVaultCache());

describe('envelopes', () => {
  it('round-trips secrets and binds them to the connection id', async () => {
    const { b } = memoryBackend();
    const v = await openVault(b, { log: logSink(), now: NOW });
    const env = await v.seal('con_a', { url: 'https://hooks.example.test/x', signingSecret: 'whsec_x' });
    expect(env.kid).toBe(1);
    expect(JSON.stringify(env)).not.toContain('hooks.example.test');
    expect(await v.open('con_a', env)).toEqual({ url: 'https://hooks.example.test/x', signingSecret: 'whsec_x' });
    await expect(v.open('con_b', env)).rejects.toMatchObject({ code: 'VAULT_SECRET_MISMATCH' });
    const tampered = { ...env, ct: `${env.ct.slice(0, -2)}AA` };
    await expect(v.open('con_a', tampered)).rejects.toMatchObject({ code: 'VAULT_SECRET_MISMATCH' });
  });
});

describe('first use', () => {
  it('creates one key under 20 parallel first opens and writes the backup + fingerprint', async () => {
    const { b, settings, kv } = memoryBackend();
    const vaults = await Promise.all(
      Array.from({ length: 20 }, () => openVault(b, { log: logSink(), now: NOW, fresh: true })),
    );
    expect(new Set(vaults.map((v) => v.fp)).size).toBe(1);
    expect(settings.get(VAULT_SETTING.backup)).toBe(settings.get(VAULT_SETTING.key));
    expect(kv.get(VAULT_KV.fingerprint)).toMatchObject({ kid: 1, fp: vaults[0]?.fp });
  });
});

describe('key guard', () => {
  it('restores a cleared key from the backup and keeps every secret readable', async () => {
    const { b, settings, kv } = memoryBackend();
    const log = logSink();
    const env = await (await openVault(b, { log, now: NOW })).seal('con_a', { apiKey: 'k1' });
    settings.delete(VAULT_SETTING.key);
    const healed = await openVault(b, { log, now: NOW, fresh: true });
    expect(healed.event).toBe('healed');
    expect(kv.get(VAULT_KV.healed)).toBe(new Date(NOW).toISOString());
    expect(await healed.open('con_a', env)).toEqual({ apiKey: 'k1' });
    expect(settings.get(VAULT_SETTING.key)).toBe(settings.get(VAULT_SETTING.backup));
    expect(log.lines).toContain('vault key restored from backup');
  });

  it('rewrites a junk backup from the live key', async () => {
    const { b, settings } = memoryBackend();
    await openVault(b, { log: logSink(), now: NOW });
    settings.set(VAULT_SETTING.backup, 'not a key');
    const v = await openVault(b, { log: logSink(), now: NOW, fresh: true });
    expect(v.event).toBe('backupRestored');
    expect(settings.get(VAULT_SETTING.backup)).toBe(settings.get(VAULT_SETTING.key));
  });

  it('moves to kid 2 when both copies were replaced; old secrets need reconnecting', async () => {
    const { b, settings } = memoryBackend();
    const env = await (await openVault(b, { log: logSink(), now: NOW })).seal('con_a', { apiKey: 'k1' });
    settings.delete(VAULT_SETTING.key);
    settings.delete(VAULT_SETTING.backup);
    const v = await openVault(b, { log: logSink(), now: NOW, fresh: true });
    expect(v.event).toBe('replaced');
    expect(v.kid).toBe(2);
    expect(v.canOpen(env)).toBe(false);
    await expect(v.open('con_a', env)).rejects.toMatchObject({ code: 'VAULT_KEY_REPLACED' });
  });

  it('maps EmDash settings errors to vault codes', () => {
    expect(fromSettingError({ code: 'PLUGIN_SETTING_ENCRYPTION_KEY_UNKNOWN' })?.code).toBe('VAULT_SITE_KEY_CHANGED');
    expect(fromSettingError({ code: 'PLUGIN_SETTING_ENCRYPTION_KEY_MISSING' })?.code).toBe('VAULT_NO_SITE_KEY');
    expect(fromSettingError({ code: 'INVALID_ENCRYPTION_KEY' })?.code).toBe('VAULT_SITE_KEY_MALFORMED');
    expect(fromSettingError(new Error('other'))).toBeNull();
    expect(new VaultError('VAULT_KEY_REPLACED').status).toBe(409);
  });
});

describe('rotation', () => {
  it('re-encrypts 45 connections in 3 steps while old and new envelopes both open', async () => {
    const { b, settings, kv } = memoryBackend();
    const repo = memoryRepo();
    const v1 = await openVault(b, { log: logSink(), now: NOW });
    for (let i = 0; i < 45; i++)
      await repo.save(`con_${i}`, conn(await v1.seal(`con_${i}`, { apiKey: `k${i}` })), null);
    const oldKey = settings.get(VAULT_SETTING.key);
    const step1 = await rotateStep(b, repo, logSink(), NOW);
    expect(step1).toEqual({ done: 20, total: 45, finished: false, kid: 1 });
    const mid = await openVault(b, { log: logSink(), now: NOW, fresh: true });
    const moved = (await repo.get('con_0'))?.secrets;
    const stayed = (await repo.get('con_44'))?.secrets;
    expect([moved?.kid, stayed?.kid]).toEqual([2, 1]);
    expect(await mid.open('con_0', moved as never)).toEqual({ apiKey: 'k0' });
    expect(await mid.open('con_44', stayed as never)).toEqual({ apiKey: 'k44' });
    expect((await rotateStep(b, repo, logSink(), NOW)).finished).toBe(false);
    const last = await rotateStep(b, repo, logSink(), NOW);
    expect(last).toEqual({ done: 45, total: 45, finished: true, kid: 2 });
    expect(settings.get(VAULT_SETTING.key)).not.toBe(oldKey);
    expect(settings.get(VAULT_SETTING.backup)).toBe(settings.get(VAULT_SETTING.key));
    expect(kv.has(VAULT_KV.next)).toBe(false);
    const v2 = await openVault(b, { log: logSink(), now: NOW });
    expect(v2.kid).toBe(2);
    for (const { id, doc } of await repo.listAll()) expect((await v2.open(id, doc.secrets)).apiKey).toMatch(/^k/);
  });

  it('a stale isolate reloads once when it meets a newer kid', async () => {
    const { b } = memoryBackend('stale');
    const repo = memoryRepo();
    const stale = await openVault(b, { log: logSink(), now: NOW });
    await repo.save('con_x', conn(await stale.seal('con_x', { apiKey: 'kx' })), null);
    await rotateStep(b, repo, logSink(), NOW);
    const env = (await repo.get('con_x'))?.secrets;
    expect(env?.kid).toBe(2);
    expect(await stale.open('con_x', env as never)).toEqual({ apiKey: 'kx' });
  });

  it('completes a rotation that stopped after the new key reached the key setting', async () => {
    const { b, settings, kv } = memoryBackend();
    const repo = memoryRepo();
    const v1 = await openVault(b, { log: logSink(), now: NOW });
    for (let i = 0; i < 25; i++)
      await repo.save(`con_${i}`, conn(await v1.seal(`con_${i}`, { apiKey: `k${i}` })), null);
    await rotateStep(b, repo, logSink(), NOW);
    const mid = await openVault(b, { log: logSink(), now: NOW, fresh: true });
    for (const { id, doc } of await repo.listAll()) {
      if (doc.secrets.kid !== 1) continue;
      const hit = await repo.getVersioned(id);
      await repo.save(
        id,
        { ...doc, secrets: await mid.sealNext(id, await mid.open(id, doc.secrets)) },
        hit?.revision ?? null,
      );
    }
    const rec = kv.get(VAULT_KV.next) as NextKeyRecord;
    const live = await importDataKey(settings.get(VAULT_SETTING.key) as string, 1);
    settings.set(VAULT_SETTING.key, await openText(live, NEXT_KEY_AAD, rec.env));
    const after = await openVault(b, { log: logSink(), now: NOW, fresh: true });
    expect([after.kid, after.next, kv.has(VAULT_KV.next)]).toEqual([2, null, false]);
    expect(settings.get(VAULT_SETTING.backup)).toBe(settings.get(VAULT_SETTING.key));
    for (const { id, doc } of await repo.listAll()) expect((await after.open(id, doc.secrets)).apiKey).toMatch(/^k/);
  });
});
