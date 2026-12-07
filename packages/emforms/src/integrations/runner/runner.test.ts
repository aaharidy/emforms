/**
 * Integration Runner Tests (Node + workerd): lookup, connections + vault, rate limits, mapping, gate, health
 */

/**
 * External Dependencies
 */
import { beforeEach, describe, expect, it } from 'vitest';

/**
 * Internal Dependencies
 */
import type { IntegrationUse } from '@emforms/schema';
import { type AddonDefinition, type DeliveryJob, defineIntegration, type IntegrationDef } from '@emforms/sdk';
import {
  connectionDoc,
  logLines,
  memoryConnections,
  memoryKv,
  memoryVaultBackend,
} from '../../../test/integration-fakes';
import { openVault, resetVaultCache, VAULT_SETTING } from '../vault';
import { buildCatalog, summarize } from './catalog';
import { createIntegrationRunner, type RunnerPorts, resetRateMemory } from './index';

const NOW = Date.parse('2026-11-15T10:00:30.000Z');

/** Requests seen by the fake http, and the next status to answer. */
const net = { seen: [] as Array<{ url: string; signal: boolean }>, status: 200 };

/** A Pro-like add-on with one rate-limited app and a mapper. */
function proAddon(gateAnswer: 'on' | 'off' = 'on'): AddonDefinition {
  const app: IntegrationDef = defineIntegration({
    id: 'pro/crm',
    label: 'CRM',
    icon: 'plug',
    category: 'crm',
    auth: { type: 'apiKey', fields: { apiKey: { kind: 'secret', label: 'API key' } } },
    hosts: ['api.crm.example.test'],
    rateLimit: { perMinute: 2 },
    verify: async () => ({ ok: true, account: 'Acme' }),
    actions: {
      create: {
        label: 'Create',
        triggers: ['entry.completed'],
        calls: 2,
        /** Echoes what it got. */
        deliver: async (job, conn, io) => {
          const res = await io.http.fetch('https://api.crm.example.test/contacts');
          if (res.status === 401) return { ok: false, retry: false, code: 'CRM_UNAUTHORIZED', message: 'Bad key' };
          if (res.status === 403) return { ok: false, retry: false, code: 'CRM_AUTH_FAILED', message: 'Bad key' };
          if (res.status === 423)
            return { ok: false, retry: false, code: 'CRM_LOCKED', message: 'Locked', reconnect: true };
          return { ok: true, ref: `${conn.secrets.apiKey}:${JSON.stringify(job.mapped)}` };
        },
      },
    },
  });
  return {
    id: 'pro',
    version: '1.0.0',
    apiVersion: '^1',
    integrations: [app],
    fieldMappers: [
      {
        id: 'pro-map',
        map: (mapping, answers) =>
          Object.fromEntries(Object.entries(mapping).map(([k, s]) => [k, 'field' in s ? answers[s.field] : null])),
        matches: (when, answers) => JSON.stringify(when) !== '"never"' && answers.q_ok === 'yes',
      },
    ],
    gate: async () => gateAnswer,
  };
}

/** Builds ports over fakes. */
async function setup(addon = proAddon()) {
  const { backend, settings } = memoryVaultBackend();
  const connections = memoryConnections();
  const kv = memoryKv();
  const log = logLines();
  const vault = await openVault(backend, { log, now: NOW });
  await connections.save(
    'con_crm',
    connectionDoc(await vault.seal('con_crm', { apiKey: 'k_live' }), { integration: 'pro/crm' }),
    null,
  );
  const ports: RunnerPorts = {
    catalog: buildCatalog([addon]),
    connections,
    openVault: () => openVault(backend, { log, now: NOW }),
    kv,
    http: {
      fetch: async (url, init) => {
        net.seen.push({ url, signal: init?.signal instanceof AbortSignal });
        return new Response(null, { status: net.status });
      },
    },
    log,
    now: () => NOW,
    gate: async (a, feature, fn) => {
      const g = await a.gate?.(feature, {} as never);
      return g === 'off' ? { ran: false, code: 'PRO_REQUIRED' } : { ran: true, value: await fn() };
    },
  };
  return { ports, runner: createIntegrationRunner(ports), connections, settings, kv, log };
}

/** A job for one use. */
function job(use: Partial<IntegrationUse> = {}, answers: DeliveryJob['answers'] = { q_ok: 'yes' }): DeliveryJob {
  return {
    deliveryId: 'job_ent_1:use_1',
    entryId: 'ent_1',
    formId: 'frm_1',
    formRev: 1,
    use: { id: 'use_1', integration: 'pro/crm', connectionId: 'con_crm', action: 'create', enabled: true, ...use },
    answers,
    labels: {},
    mapped: null,
  };
}

beforeEach(() => {
  resetVaultCache();
  resetRateMemory();
  net.seen = [];
  net.status = 200;
});

describe('catalog', () => {
  it('lists core presets first, refuses duplicates and invalid modules', () => {
    const bad = {
      ...proAddon(),
      integrations: [{ ...proAddon().integrations?.[0], id: 'core/webhook' } as IntegrationDef],
    };
    const c = buildCatalog([bad]);
    expect([...c.byId.keys()]).toEqual(['core/webhook', 'core/zapier', 'core/make', 'core/n8n']);
    expect(c.skipped).toEqual([{ id: 'core/webhook', issues: ['id already registered'] }]);
    const view = summarize(c.byId.get('core/zapier') as never);
    expect(view).toMatchObject({ auth: 'url', source: 'core', signing: { label: 'Signing secret' } });
    expect(view.fields[0]).toMatchObject({ key: 'url', kind: 'secret', label: 'Catch Hook URL' });
    expect(JSON.stringify(view)).not.toContain('function');
  });
});

describe('createIntegrationRunner', () => {
  it('counts HTTP calls plus one for the connection reads', async () => {
    const { runner } = await setup();
    expect(runner.calls(job().use)).toBe(3);
    expect(runner.calls({ ...job().use, integration: 'core/webhook', action: 'send' })).toBe(2);
    expect(runner.calls({ ...job().use, integration: 'nope/x' })).toBe(1);
  });

  it('delivers with the decrypted secret, Pro mapping and a timeout on every call', async () => {
    const { runner } = await setup();
    const r = await runner.deliver(job({ mapping: { email: { field: 'q_ok' } } }));
    expect(r).toEqual({ ok: true, ref: 'k_live:{"email":"yes"}' });
    expect(net.seen).toEqual([{ url: 'https://api.crm.example.test/contacts', signal: true }]);
  });

  it('skips the send when the Pro condition does not hold', async () => {
    const { runner } = await setup();
    const r = await runner.deliver(job({ when: { field: 'q_ok', op: 'eq', value: 'yes' } as never }, { q_ok: 'no' }));
    expect(r).toEqual({ ok: true, ref: 'Skipped: condition not met' });
    expect(net.seen).toHaveLength(0);
  });

  it('defers over the per-minute limit without an attempt', async () => {
    const { runner } = await setup();
    await runner.deliver(job());
    await runner.deliver(job());
    const third = await runner.deliver(job());
    expect(third).toMatchObject({ ok: false, retry: true, code: 'RATE_LIMITED', retryAfterMs: 30_000 });
    expect(net.seen).toHaveLength(2);
  });

  it('fails permanently for unknown modules, missing or mismatched connections', async () => {
    const { runner } = await setup();
    expect(await runner.deliver(job({ integration: 'pro/none' }))).toMatchObject({
      code: 'INTEGRATION_NOT_FOUND',
      retry: false,
    });
    expect(await runner.deliver(job({ connectionId: 'con_gone' }))).toMatchObject({
      code: 'CONNECTION_INVALID',
      retry: false,
    });
    expect(await runner.deliver(job({ connectionId: null }))).toMatchObject({ code: 'CONNECTION_INVALID' });
  });

  it('marks the connection on a permanent error and clears it on the next success', async () => {
    const { runner, connections } = await setup();
    net.status = 401;
    expect(await runner.deliver(job())).toMatchObject({ code: 'CRM_UNAUTHORIZED', retry: false });
    expect((await connections.get('con_crm'))?.status).toBe('error');
    net.status = 200;
    await runner.deliver(job());
    expect(await connections.get('con_crm')).toMatchObject({ status: 'ok', lastError: null });
  });

  it('pauses on <ID>_AUTH_FAILED or reconnect: true and asks for a reconnect', async () => {
    for (const status of [403, 423]) {
      resetRateMemory();
      const { runner, connections } = await setup();
      net.status = status;
      expect(await runner.deliver(job())).toMatchObject({
        ok: false,
        retry: true,
        paused: true,
        waitFor: 'con_crm',
        retryAfterMs: 3_600_000,
      });
      expect((await connections.get('con_crm'))?.status).toBe('reconnect');
    }
  });

  it('makes no provider call while the key waits for a reconnect, and sends once it is fixed', async () => {
    const { runner, connections } = await setup();
    net.status = 403;
    await runner.deliver(job());
    net.status = 200;
    expect(await runner.deliver(job())).toMatchObject({ paused: true, code: 'CRM_AUTH_FAILED', waitFor: 'con_crm' });
    expect(net.seen).toHaveLength(1);
    const hit = await connections.getVersioned('con_crm');
    if (!hit) throw new Error('connection missing');
    await connections.save('con_crm', { ...hit.doc, status: 'ok', lastError: null }, hit.revision);
    expect(await runner.deliver(job())).toMatchObject({ ok: true });
    expect(net.seen).toHaveLength(2);
  });

  it('pauses deliveries and asks for a reconnect when the vault key was replaced', async () => {
    const { runner, connections, settings } = await setup();
    settings.delete(VAULT_SETTING.key);
    settings.delete(VAULT_SETTING.backup);
    resetVaultCache();
    const r = await runner.deliver(job());
    expect(r).toMatchObject({ ok: false, retry: true, code: 'VAULT_KEY_REPLACED', paused: true, waitFor: 'con_crm' });
    expect((await connections.get('con_crm'))?.status).toBe('reconnect');
    expect(net.seen).toHaveLength(0);
  });

  it('pauses (not fails) when the add-on gate is off', async () => {
    const { runner } = await setup(proAddon('off'));
    expect(await runner.deliver(job())).toMatchObject({ ok: false, retry: true, code: 'PRO_REQUIRED', paused: true });
  });

  it('turns a throwing module into a retryable failure without personal data', async () => {
    const { ports, log } = await setup();
    ports.http = {
      fetch: async () => {
        throw new Error('sam@example.test');
      },
    };
    const r = await createIntegrationRunner(ports).deliver(job());
    expect(r).toMatchObject({ ok: false, retry: true, code: 'INTEGRATION_FAILED' });
    expect(JSON.stringify(r) + log.lines.join()).not.toContain('sam@example.test');
  });
});
