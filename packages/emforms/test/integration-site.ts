/**
 * Integration Site Helpers
 *
 * Boots a site with a test `EMDASH_ENCRYPTION_KEY` and the fake network, plus helpers to connect webhooks, publish
 * forms with integration uses, submit, and drive the outbox. Registers its own Vitest hooks.
 */

/**
 * External Dependencies
 */
import { afterAll, beforeAll, beforeEach, expect } from 'vitest';

/**
 * Internal Dependencies
 */
import { defaultFormSettings, type IntegrationUse, type OutboxJob } from '@emforms/schema';
import type { CreateConnectionView } from '@emforms/sdk';
import { resetVaultCache } from '@/integrations/vault';
import { privateCall } from './admin-call';
import { type FakeNet, installFakeNet, TEST_SITE_KEY } from './fake-net';
import { seedContact, tokenAged } from './fixtures';
import { bootSite, type TestSite } from './harness';

/** Helpers bound to one booted site. */
export interface IntegrationSite {
  /** The site (set in `beforeAll`). */
  site: TestSite;
  /** The fake network (set in `beforeAll`). */
  net: FakeNet;
  /** Adds a receiver answering these statuses in order (then 200). */
  receiver(host: string, answers?: Array<number | [number, Record<string, string>]>): void;
  /** Adds a webhook-style connection as admin. */
  connect(url: string, integration?: string): Promise<{ id: string; secret: string }>;
  /** A webhook use. */
  use(id: string, connectionId: string, extra?: Partial<IntegrationUse>): IntegrationUse;
  /** Publishes a form that sends only to these uses. */
  formWith(uses: IntegrationUse[]): Promise<string>;
  /** JS submit; returns the entry's outbox job id. */
  submit(formId: string, name: string): Promise<string>;
  /** Reads a job. */
  job(id: string): Promise<OutboxJob>;
  /** Makes a job due now and runs `outbox_retry`. */
  retryNow(id: string): Promise<OutboxJob>;
}

/** Boots the site for one test file and returns the helpers. */
export function setupIntegrationSite(): IntegrationSite {
  let forms = 0;
  let sends = 0;
  const h = {} as IntegrationSite;

  beforeAll(async () => {
    process.env.EMDASH_ENCRYPTION_KEY = TEST_SITE_KEY;
    h.net = installFakeNet();
    resetVaultCache();
    h.site = await bootSite();
  });
  afterAll(() => h.net.restore());
  beforeEach(() => {
    h.net.seen = [];
    h.net.receivers.clear();
    h.net.dns.clear();
  });

  h.receiver = (host, answers = []) => {
    h.net.receivers.set(host, () => {
      const next = answers.shift() ?? 200;
      const [status, headers] = Array.isArray(next) ? next : [next, {}];
      return new Response('{"received":true}', { status, headers });
    });
  };
  h.connect = async (url, integration = 'core/webhook') => {
    const res = await privateCall<CreateConnectionView>(h.site, 'integrations/connections/create', {
      integration,
      label: 'CRM sync',
      secrets: { url },
    });
    if (!res.data?.ok) throw new Error(`connect failed: ${JSON.stringify(res)}`);
    return { id: res.data.connection.id, secret: res.data.generated.signingSecret ?? '' };
  };
  h.use = (id, connectionId, extra = {}) => ({
    id,
    integration: 'core/webhook',
    connectionId,
    action: 'send',
    enabled: true,
    ...extra,
  });
  h.formWith = async (uses) => {
    const settings = {
      ...defaultFormSettings(),
      integrations: uses,
      spam: { turnstile: false, honeypot: true, minFillMs: 0 },
    };
    forms += 1;
    return h.site.run((deps) => seedContact(deps, `int-${forms}`, settings));
  };
  h.submit = async (formId, name) => {
    sends += 1;
    const token = await h.site.run((deps) => tokenAged(deps, formId, 10_000));
    const res = await h.site.call('submit', {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({
        token,
        idemKey: `idem-int-${sends}-0123456789`,
        answers: { q_name: name, q_email: 'sam@example.test' },
      }),
      settle: true,
    });
    expect(res.status).toBe(200);
    const page = await h.site.run((deps) =>
      deps.repo.entries.page({
        formId,
        status: 'new',
        from: '2000-01-01T00:00:00Z',
        to: '2100-01-01T00:00:00Z',
        limit: 1,
      }),
    );
    return `job_${page.items[0]?.id}`;
  };
  h.job = (id) => h.site.run((deps) => deps.repo.outbox.get(id)) as Promise<OutboxJob>;
  h.retryNow = async (id) => {
    await h.site.run(async (deps) => {
      const j = await deps.repo.outbox.get(id);
      if (j) await deps.repo.outbox.save(id, { ...j, runAt: new Date(Date.now() - 1000).toISOString() });
      return null;
    });
    await h.site.cron('outbox_retry');
    return h.job(id);
  };
  return h;
}
