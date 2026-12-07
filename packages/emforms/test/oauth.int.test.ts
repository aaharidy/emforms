/**
 * OAuth Integration Tests (Node, real runtime): start → public return → claim, replay, bad state, deny,
 * user binding, PKCE, sealed tokens, no secrets in logs. Uses a test-only add-on with an `oauth2` integration.
 */

/**
 * External Dependencies
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

/**
 * Internal Dependencies
 */
import { defineAddon, defineIntegration } from '@emforms/sdk';
import { resetVaultCache } from '@/integrations/vault';
import { b64url, utf8 } from '@/security';
import { privateCall } from './admin-call';
import { type FakeNet, installFakeNet, TEST_SITE_KEY } from './fake-net';
import { bootSite, type TestSite } from './harness';

let net: FakeNet;
let site: TestSite;

/** Token calls the fake broker got. */
const brokerCalls: URLSearchParams[] = [];

defineAddon({
  id: 'acme',
  version: '0.0.1',
  apiVersion: '^1',
  integrations: [
    defineIntegration({
      id: 'acme/crm',
      label: 'Acme CRM',
      icon: 'plug',
      category: 'crm',
      auth: {
        type: 'oauth2',
        provider: 'acme',
        scopes: ['contacts.write'],
        authorizeUrl: 'https://broker.example.test/authorize',
        clientId: 'emforms-test',
        /** Swaps the code at the fake broker. */
        exchange: async (input, io) => {
          const body = new URLSearchParams({
            code: input.code,
            code_verifier: input.verifier,
            redirect_uri: input.redirectUri,
          });
          const res = await io.http.fetch('https://broker.example.test/token', {
            method: 'POST',
            body: body.toString(),
          });
          if (!res.ok) return { ok: false, error: 'denied' };
          const t = (await res.json()) as { access_token: string; account: string };
          return { ok: true, account: t.account, secrets: { accessToken: t.access_token } };
        },
      },
      hosts: ['broker.example.test'],
      verify: async () => ({ ok: true, account: 'Acme Ltd' }),
      actions: { sync: { label: 'Sync', triggers: ['entry.completed'], deliver: async () => ({ ok: true }) } },
    }),
  ],
});

beforeAll(async () => {
  process.env.EMDASH_ENCRYPTION_KEY = TEST_SITE_KEY;
  net = installFakeNet();
  net.receivers.set('broker.example.test', async (req) => {
    brokerCalls.push(new URLSearchParams(await req.text()));
    return Response.json({ access_token: 'at_secret_value_1234', account: 'Acme Ltd' });
  });
  resetVaultCache();
  site = await bootSite();
});

afterAll(() => net.restore());

/** Starts a flow as a user; returns the authorize URL. */
async function start(user: 'admin' | 'admin2' = 'admin'): Promise<URL> {
  const res = await privateCall<{ authorizeUrl: string }>(
    site,
    'oauth/start',
    { integration: 'acme/crm', label: 'Sales' },
    user,
  );
  return new URL(res.data.authorizeUrl);
}

/** Calls the public return route; returns the relative Location. */
async function back(query: string): Promise<string> {
  const res = await site.call(`oauth/return?${query}`, { method: 'GET' });
  expect(res.status).toBe(303);
  return res.headers.get('location') ?? '';
}

describe('oauth start → return → claim', () => {
  it('builds an authorize URL with signed state and PKCE S256', async () => {
    const url = await start();
    expect(url.origin + url.pathname).toBe('https://broker.example.test/authorize');
    expect(url.searchParams.get('code_challenge_method')).toBe('S256');
    expect(url.searchParams.get('redirect_uri')).toBe(
      'http://site.example.test/_emdash/api/plugins/emforms/oauth/return',
    );
    expect(url.searchParams.get('state')?.split('.')).toHaveLength(2);
  });

  it('parks the code, refuses a replay, and only the starting admin can claim it', async () => {
    const url = await start();
    const state = url.searchParams.get('state') ?? '';
    const location = await back(`state=${encodeURIComponent(state)}&code=code_abc`);
    expect(location).toMatch(/^\/_emdash\/admin\/plugins\/emforms\/integrations\?oauth=[A-Za-z0-9_-]+$/);
    expect(await back(`state=${encodeURIComponent(state)}&code=code_abc`)).toContain('oauth_err=STATE_USED');
    const ref = new URL(location, 'http://x').searchParams.get('oauth') ?? '';
    const stolen = await privateCall(site, 'oauth/claim', { ref }, 'admin2');
    expect([stolen.status, stolen.error?.code]).toEqual([403, 'OAUTH_USER_MISMATCH']);
    expect(brokerCalls).toHaveLength(0);
  });

  it('swaps the code for the right admin and seals the tokens in a new connection', async () => {
    const url = await start();
    const location = await back(`state=${encodeURIComponent(url.searchParams.get('state') ?? '')}&code=code_ok`);
    const ref = new URL(location, 'http://x').searchParams.get('oauth') ?? '';
    const claimed = await privateCall<{ connection: { id: string; account: string; integration: string } }>(
      site,
      'oauth/claim',
      { ref },
    );
    expect(claimed.data.connection).toMatchObject({ integration: 'acme/crm', account: 'Acme Ltd' });
    const call = brokerCalls.at(-1);
    expect(call?.get('code')).toBe('code_ok');
    const verifier = call?.get('code_verifier') ?? '';
    const digest = b64url(new Uint8Array(await crypto.subtle.digest('SHA-256', utf8(verifier))));
    expect(digest).toBe(url.searchParams.get('code_challenge'));
    const raw = await site.run(async (_d, ctx) =>
      JSON.stringify(
        await (ctx.storage as never as { connections: { get(id: string): Promise<unknown> } }).connections.get(
          claimed.data.connection.id,
        ),
      ),
    );
    expect(raw).not.toContain('at_secret_value');
    expect((await privateCall(site, 'oauth/claim', { ref })).error?.code).toBe('CLAIM_UNKNOWN');
  });

  it('answers bad, missing and denied returns with clear codes', async () => {
    const url = await start();
    const state = url.searchParams.get('state') ?? '';
    expect(await back(`state=${encodeURIComponent(`${state.split('.')[0]}.AAAA`)}&code=x`)).toContain('STATE_BAD_SIG');
    expect(await back('code=x')).toContain('MISSING_PARAMS');
    expect(await back(`state=${encodeURIComponent(state)}&error=access_denied`)).toContain('PROVIDER_ACCESS_DENIED');
    expect(await back(`state=${encodeURIComponent(state)}&code=x`)).toContain('STATE_USED');
  });

  it('keeps codes and tokens out of the logs and stays inside a small query budget', async () => {
    const url = await start();
    const before = site.queries.count;
    await back(`state=${encodeURIComponent(url.searchParams.get('state') ?? '')}&code=code_logcheck`);
    const used = site.queries.count - before;
    process.stderr.write(`[queries] oauth/return: ${used}\n`);
    expect(used).toBeLessThanOrEqual(12);
    const all = site.logs.join('\n');
    expect(all).not.toContain('code_logcheck');
    expect(all).not.toContain('at_secret_value');
  });

  it('refuses to start an integration without OAuth', async () => {
    const res = await privateCall(site, 'oauth/start', { integration: 'core/webhook' });
    expect([res.status, res.error?.code]).toEqual([409, 'OAUTH_NOT_CONFIGURED']);
  });
});
