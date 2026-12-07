/**
 * Add-on Secrets + Core Access Tests (Node + workerd)
 */

/**
 * External Dependencies
 */
import { afterEach, describe, expect, it } from 'vitest';

/**
 * Internal Dependencies
 */
import type { SecretSealer } from '@emforms/sdk';
import type { FormsRepository } from '@/engine/ports';
import { createCoreAccess } from './core-access';
import { addonSecretKey, createAddonSecrets, setSecretSealer } from './secrets';

/** In-memory KV + log, shaped like the parts of `PluginContext` the secrets read. */
function fakeCtx() {
  const kv = new Map<string, unknown>();
  const warnings: string[] = [];
  const ctx = {
    kv: {
      get: async (k: string) => kv.get(k) ?? null,
      set: async (k: string, v: unknown) => void kv.set(k, v),
      delete: async (k: string) => kv.delete(k),
      compareAndSet: async (k: string, _r: string | null, v: unknown) => {
        if (kv.has(k)) return { applied: false };
        kv.set(k, v);
        return { applied: true, revision: '1' };
      },
    },
    log: { warn: (m: string) => warnings.push(m), info: (m: string) => warnings.push(m) },
  };
  return { ctx: ctx as never, kv, warnings };
}

afterEach(() => setSecretSealer(null));

/** Reversing sealer with a kid; kid 0 envelopes ask for a re-seal. */
function reversing(kid: number): SecretSealer & { needsReseal(env: { kid: number }): boolean } {
  /** Reverses text. */
  const rev = (t: string) => t.split('').reverse().join('');
  return {
    seal: async (_aad, text) => ({ kid, iv: 'iv', ct: rev(text) }),
    open: async (_aad, env) => rev(env.ct),
    needsReseal: (env) => env.kid === 0,
  };
}

describe('createAddonSecrets', () => {
  it('fails closed until a sealer is installed', async () => {
    const { ctx } = fakeCtx();
    await expect(createAddonSecrets(ctx, 'pro').set('licenceKey', 'x')).rejects.toMatchObject({
      code: 'VAULT_UNAVAILABLE',
    });
  });

  it('keeps envelopes in core KV and opens them again', async () => {
    setSecretSealer(() => reversing(1));
    const { ctx, kv } = fakeCtx();
    const secrets = createAddonSecrets(ctx, 'pro');
    await secrets.set('licenceKey', 'key-0002');
    expect(JSON.stringify(kv.get(addonSecretKey('pro', 'licenceKey')))).not.toContain('key-0002');
    expect(await secrets.get('licenceKey')).toBe('key-0002');
    expect(await createAddonSecrets(ctx, 'other').get('licenceKey')).toBeNull();
    expect(await secrets.delete('licenceKey')).toBe(true);
    expect(await secrets.get('licenceKey')).toBeNull();
  });

  it('re-seals an envelope from a retired scheme on first read', async () => {
    setSecretSealer(() => reversing(4));
    const { ctx, kv, warnings } = fakeCtx();
    kv.set(addonSecretKey('pro', 'licenceKey'), { kid: 0, iv: 'iv', ct: 'dlo' });
    expect(await createAddonSecrets(ctx, 'pro').get('licenceKey')).toBe('old');
    expect(kv.get(addonSecretKey('pro', 'licenceKey'))).toEqual({ kid: 4, iv: 'iv', ct: 'dlo' });
    expect(warnings).toEqual(['add-on secret re-sealed']);
  });

  it('keeps the old envelope when the re-seal fails', async () => {
    setSecretSealer(() => ({ ...reversing(4), seal: () => Promise.reject(new Error('down')) }));
    const { ctx, kv, warnings } = fakeCtx();
    kv.set(addonSecretKey('pro', 'licenceKey'), { kid: 0, iv: 'iv', ct: 'dlo' });
    expect(await createAddonSecrets(ctx, 'pro').get('licenceKey')).toBe('old');
    expect(kv.get(addonSecretKey('pro', 'licenceKey'))).toMatchObject({ kid: 0 });
    expect(warnings).toEqual(['add-on secret re-seal failed']);
  });

  it('returns null (and logs ids only) when the envelope does not open, and refuses bad names', async () => {
    setSecretSealer(() => ({ ...reversing(1), open: () => Promise.reject(new Error('no')) }));
    const { ctx, kv, warnings } = fakeCtx();
    kv.set(addonSecretKey('pro', 'licenceKey'), { kid: 7, iv: 'AAAA', ct: 'AAAA' });
    expect(await createAddonSecrets(ctx, 'pro').get('licenceKey')).toBeNull();
    expect(warnings).toEqual(['add-on secret unreadable']);
    await expect(createAddonSecrets(ctx, 'pro').set('bad name', 'x')).rejects.toThrow(RangeError);
  });

  it('uses the sealer installed by the vault', async () => {
    const calls: string[] = [];
    const vault: SecretSealer = {
      /** Records the AAD and reverses the text. */
      seal: async (aad, text) => {
        calls.push(aad);
        return { kid: 3, iv: 'iv', ct: text.split('').reverse().join('') };
      },
      open: async (_aad, env) => env.ct.split('').reverse().join(''),
    };
    setSecretSealer(() => vault);
    const { ctx } = fakeCtx();
    const secrets = createAddonSecrets(ctx, 'pro');
    await secrets.set('token', 'abc');
    expect([await secrets.get('token'), calls]).toEqual(['abc', ['emforms:addon:pro:token']]);
  });
});

describe('createCoreAccess', () => {
  it('reads windows oldest first and refuses unbounded ones', async () => {
    const seen: unknown[] = [];
    const repo = {
      entries: {
        /** Records the query. */
        page: async (q: unknown) => {
          seen.push(q);
          return { items: [{ id: 'ent_1', doc: { createdAt: 'a' } }], cursor: null, hasMore: false };
        },
      },
      counters: { range: async () => [{ formId: 'f', day: '20261115', views: 1 }] },
    } as unknown as FormsRepository;
    const core = createCoreAccess(repo);
    const page = await core.entries.window({
      formId: 'f',
      status: 'new',
      from: '2026-11-01',
      to: '2026-11-02',
      limit: 500,
    });
    expect(page).toEqual({ items: [{ id: 'ent_1', data: { createdAt: 'a' } }], hasMore: false });
    expect(seen[0]).toMatchObject({ order: 'asc', limit: 100 });
    await expect(core.entries.window({ formId: 'f', status: 'new', from: 'b', to: 'a', limit: 1 })).rejects.toThrow(
      RangeError,
    );
    expect([...(await core.counters.getMany('f', ['20261115', '20261115'])).keys()]).toEqual(['20261115']);
  });
});
