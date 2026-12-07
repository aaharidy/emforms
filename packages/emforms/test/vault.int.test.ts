/**
 * Vault Integration Tests (Node, real EmDash settings encryption): self-heal, replaced key + re-enter, rotation
 */

/**
 * External Dependencies
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

/**
 * Internal Dependencies
 */
import { defaultFormSettings, type OutboxJob } from '@emforms/schema';
import type { CreateConnectionView, RotateStepView, VaultStatusView } from '@emforms/sdk';
import { resetVaultCache, VAULT_SETTING } from '@/integrations/vault';
import { privateCall } from './admin-call';
import { type FakeNet, installFakeNet, TEST_SITE_KEY } from './fake-net';
import { seedContact, tokenAged } from './fixtures';
import { bootSite, type TestSite } from './harness';

let net: FakeNet;
let site: TestSite;
let n = 0;
let sends = 0;

beforeAll(async () => {
  process.env.EMDASH_ENCRYPTION_KEY = TEST_SITE_KEY;
  net = installFakeNet();
  resetVaultCache();
  site = await bootSite();
});

afterAll(() => net.restore());

beforeEach(() => {
  net.seen = [];
  net.receivers.set('hooks.example.test', () => new Response(null, { status: 200 }));
});

/** Adds a webhook connection and a form that sends to it. */
async function setup(): Promise<{ connectionId: string; formId: string }> {
  n += 1;
  const res = await privateCall<CreateConnectionView>(site, 'integrations/connections/create', {
    integration: 'core/webhook',
    label: `Hook ${n}`,
    secrets: { url: `https://hooks.example.test/v${n}` },
  });
  if (!res.data.ok) throw new Error(res.data.code);
  const connectionId = res.data.connection.id;
  const settings = {
    ...defaultFormSettings(),
    integrations: [{ id: 'use_v', integration: 'core/webhook', connectionId, action: 'send', enabled: true }],
    spam: { turnstile: false, honeypot: true, minFillMs: 0 },
  };
  const formId = await site.run((deps) => seedContact(deps, `vault-${n}`, settings));
  return { connectionId, formId };
}

/** Submits one entry and returns its outbox job. */
async function submit(formId: string): Promise<{ id: string; job: OutboxJob }> {
  sends += 1;
  const token = await site.run((deps) => tokenAged(deps, formId, 10_000));
  await site.call('submit', {
    method: 'POST',
    headers: { 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify({
      token,
      idemKey: `idem-vault-${sends}-0123456789`,
      answers: { q_name: 'Vee', q_email: 'vee@example.test' },
    }),
    settle: true,
  });
  const page = await site.run((deps) =>
    deps.repo.entries.page({
      formId,
      status: 'new',
      from: '2000-01-01T00:00:00Z',
      to: '2100-01-01T00:00:00Z',
      limit: 1,
    }),
  );
  const id = `job_${page.items[0]?.id}`;
  return { id, job: (await site.run((deps) => deps.repo.outbox.get(id))) as OutboxJob };
}

/** Deletes vault settings like the auto settings page's "Clear stored value". */
async function clear(...keys: string[]): Promise<void> {
  await site.run(async (_d, ctx) => {
    for (const k of keys) await ctx.settings.delete(k);
    return null;
  });
  resetVaultCache();
}

/** Reads the vault status. */
async function status(): Promise<VaultStatusView> {
  return (await privateCall<VaultStatusView>(site, 'integrations/vault')).data;
}

describe('vault key guard on real settings', () => {
  it('restores a cleared key from the backup, keeps delivering and shows a one-time notice', async () => {
    const { formId } = await setup();
    expect((await status()).state).toBe('ok');
    await clear(VAULT_SETTING.key);
    const healed = await status();
    expect(healed).toMatchObject({ state: 'healed', backupMatches: true, kid: 1 });
    expect((await submit(formId)).job.state).toBe('done');
    await privateCall(site, 'integrations/vault/dismiss', {});
    expect((await status()).state).toBe('ok');
  });

  it('pauses deliveries when both copies are gone; re-entering the URL fixes the connection', async () => {
    const { formId, connectionId } = await setup();
    await clear(VAULT_SETTING.key, VAULT_SETTING.backup);
    const s = await status();
    expect(s.state).toBe('reconnect');
    expect(s.needsReconnect).toBeGreaterThan(0);
    const paused = await submit(formId);
    expect(paused.job.targets[0]).toMatchObject({
      state: 'pending',
      attempt: 0,
      deferrals: 0,
      waitFor: connectionId,
      lastError: { code: 'VAULT_KEY_REPLACED' },
    });
    expect(net.seen).toHaveLength(0);
    const fixed = await privateCall<CreateConnectionView>(site, 'integrations/connections/update', {
      id: connectionId,
      secrets: { url: `https://hooks.example.test/v${n}` },
    });
    expect(fixed.data).toMatchObject({ ok: true, connection: { status: 'ok' } });
    expect(fixed.data.ok && fixed.data.generated.signingSecret).toMatch(/^whsec_/);
    const due = await site.run((deps) => deps.repo.outbox.get(paused.id));
    expect(Date.parse(due?.runAt ?? '')).toBeLessThanOrEqual(Date.now());
    await site.cron('outbox_retry');
    expect((await site.run((deps) => deps.repo.outbox.get(paused.id)))?.state).toBe('done');
    expect((await submit(formId)).job.state).toBe('done');
  });

  it('rotates the key in browser-driven steps while deliveries keep working', async () => {
    const { formId } = await setup();
    const before = await status();
    let step: RotateStepView | undefined;
    for (let i = 0; i < 5 && !step?.finished; i++) {
      step = (await privateCall<RotateStepView>(site, 'integrations/vault/rotate', {})).data;
    }
    expect(step).toMatchObject({ finished: true, kid: (before.kid ?? 0) + 1 });
    const after = await status();
    expect(after.kid).toBe((before.kid ?? 0) + 1);
    expect(after.fingerprint).not.toBe(before.fingerprint);
    expect(after.backupMatches).toBe(true);
    resetVaultCache();
    expect((await submit(formId)).job.state).toBe('done');
  });
});
