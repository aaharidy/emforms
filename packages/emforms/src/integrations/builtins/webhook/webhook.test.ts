/**
 * Webhook Presets Tests (Node + workerd): signing, URL checks, status mapping, delivery, no personal data in results
 */

/**
 * External Dependencies
 */
import { describe, expect, it } from 'vitest';

/**
 * Internal Dependencies
 */
import type { Conn, DeliveryJob, IntegrationIO } from '@emforms/sdk';
import { CORE_INTEGRATIONS } from '../index';
import { fromStatus, fromThrown, parseRetryAfter } from './errors';
import { checkWebhookUrl, newSigningSecret, signWebhook, verifyWebhook, webhookIntegration } from './index';

/** A captured request. */
interface Seen {
  /** URL. */
  url: string;
  /** Headers. */
  headers: Record<string, string>;
  /** Body. */
  body: string;
}

/** Fake IO answering with a fixed response (or throwing). */
function fakeIo(answer: Response | Error): { io: IntegrationIO; seen: Seen[] } {
  const seen: Seen[] = [];
  const noop = () => undefined;
  return {
    seen,
    io: {
      log: { debug: noop, info: noop, warn: noop, error: noop },
      http: {
        fetch: async (url, init) => {
          seen.push({
            url,
            headers: Object.fromEntries(new Headers(init?.headers).entries()),
            body: String(init?.body),
          });
          if (answer instanceof Error) throw answer;
          return new Response(await answer.clone().text(), { status: answer.status, headers: answer.headers });
        },
      },
    },
  };
}

/** A delivery job with personal data in it. */
function job(): DeliveryJob {
  return {
    deliveryId: 'job_ent_01:use_hook',
    entryId: 'ent_01',
    formId: 'frm_01',
    formRev: 3,
    use: { id: 'use_hook', integration: 'core/webhook', connectionId: 'con_1', action: 'send', enabled: true },
    answers: { q_name: 'Sam Example', q_email: 'sam@example.test' },
    labels: { q_name: 'Your name', q_email: 'Email', q_unused: 'Other' },
    mapped: null,
  };
}

/** A webhook connection. */
const CONN: Conn = {
  id: 'con_1',
  config: {},
  secrets: { url: 'https://hooks.example.test/in', signingSecret: 'whsec_MfKQ9r8GKYqrTwjUPD8ILPZIo2LaLaSw' },
};

const send = webhookIntegration.actions.send as NonNullable<typeof webhookIntegration.actions.send>;

describe('Standard Webhooks signing', () => {
  it('matches the published test vector', async () => {
    const sig = await signWebhook(
      'whsec_MfKQ9r8GKYqrTwjUPD8ILPZIo2LaLaSw',
      'msg_p5jXN8AQM9LWM0D4loKWxJek',
      1614265330,
      '{"test": 2432232314}',
    );
    expect(sig).toBe('v1,g0hM9SsE+OTPJTGt/tmIKtSyZlE3uFJELVlNIOLJ1OE=');
  });

  it('round-trips a new secret and refuses a changed body or a bad secret', async () => {
    const secret = newSigningSecret();
    expect(secret).toMatch(/^whsec_[A-Za-z0-9+/]{32}$/);
    const signature = (await signWebhook(secret, 'id1', 100, '{"a":1}')) ?? '';
    const headers = { id: 'id1', timestamp: '100', signature };
    expect(await verifyWebhook(secret, headers, '{"a":1}')).toBe(true);
    expect(await verifyWebhook(secret, headers, '{"a":2}')).toBe(false);
    expect(await signWebhook('whsec_###', 'id', 1, '')).toBeNull();
  });
});

describe('checkWebhookUrl', () => {
  it.each([
    ['', 'WEBHOOK_URL_MISSING'],
    ['not a url', 'WEBHOOK_URL_INVALID'],
    ['http://hooks.example.test/x', 'WEBHOOK_URL_NOT_HTTPS'],
    ['https://user:pw@hooks.example.test/x', 'WEBHOOK_URL_INVALID'],
    ['https://localhost/x', 'WEBHOOK_ADDRESS_REFUSED'],
    ['https://192.168.1.20/webhook', 'WEBHOOK_ADDRESS_REFUSED'],
    ['https://10.0.0.1/', 'WEBHOOK_ADDRESS_REFUSED'],
    ['https://[::1]/', 'WEBHOOK_ADDRESS_REFUSED'],
    ['https://n8n.local/webhook', 'WEBHOOK_ADDRESS_REFUSED'],
    ['https://2130706433/', 'WEBHOOK_ADDRESS_REFUSED'],
  ])('refuses %s', (url, code) => {
    expect(checkWebhookUrl(url)).toMatchObject({ ok: false, code });
  });

  it('accepts a public https URL and names its host', () => {
    expect(checkWebhookUrl(' https://Hooks.Example.test/in?x=1 ')).toEqual({ ok: true, account: 'hooks.example.test' });
  });

  it('applies the Zapier and Make host rules; n8n takes any public host', async () => {
    const [, zapier, make, n8n] = CORE_INTEGRATIONS;
    const io = fakeIo(new Response(null)).io;
    const conn = (url: string): Conn => ({ id: 'c', config: {}, secrets: { url } });
    expect(await zapier?.verify(conn('https://hooks.zapier.com/hooks/catch/1/abc/'), io)).toMatchObject({ ok: true });
    expect(await zapier?.verify(conn('https://hooks.example.test/x'), io)).toMatchObject({
      code: 'WEBHOOK_URL_WRONG_HOST',
    });
    expect(await make?.verify(conn('https://hook.eu2.make.com/abc'), io)).toMatchObject({ ok: true });
    expect(await make?.verify(conn('https://make.example.test/abc'), io)).toMatchObject({ ok: false });
    expect(await n8n?.verify(conn('https://team.app.n8n.cloud/webhook/x'), io)).toMatchObject({ ok: true });
  });
});

describe('status mapping', () => {
  it.each([
    [200, true, undefined, 'HTTP 200'],
    [202, true, undefined, 'HTTP 202'],
    [429, false, true, 'WEBHOOK_RATE_LIMITED'],
    [503, false, true, 'WEBHOOK_SERVER_ERROR'],
    [408, false, true, 'WEBHOOK_TIMEOUT'],
    [400, false, false, 'WEBHOOK_REJECTED'],
    [401, false, false, 'WEBHOOK_REFUSED'],
    [404, false, false, 'WEBHOOK_NOT_FOUND'],
    [410, false, false, 'WEBHOOK_GONE'],
    [302, false, false, 'WEBHOOK_REDIRECT'],
  ])('%i → ok %s retry %s (%s)', (status, ok, retry, code) => {
    const r = fromStatus(status, null, 0);
    expect(r.ok).toBe(ok);
    if (r.ok) expect(r.ref).toBe(code);
    else expect([r.retry, r.code]).toEqual([retry, code]);
  });

  it('passes Retry-After in seconds or as a date', () => {
    expect(fromStatus(429, '30', 0)).toMatchObject({ retryAfterMs: 30_000 });
    expect(fromStatus(503, new Date(90_000).toUTCString(), 0)).toMatchObject({ retryAfterMs: 90_000 });
    expect(parseRetryAfter('soon', 0)).toBeUndefined();
  });

  it('maps SSRF refusals as permanent, DNS and network failures as retryable', () => {
    const blocked = new Error('Plugin "emforms": blocked fetch to "x": Hostname resolves to a non-public IP address');
    expect(fromThrown(blocked)).toMatchObject({ retry: false, code: 'WEBHOOK_ADDRESS_REFUSED' });
    expect(fromThrown(new Error('blocked: Could not resolve hostname: DoH failed'))).toMatchObject({ retry: true });
    expect(fromThrown(Object.assign(new Error('t'), { name: 'TimeoutError' }))).toMatchObject({
      code: 'WEBHOOK_TIMEOUT',
    });
    expect(fromThrown(new TypeError('fetch failed'))).toMatchObject({ retry: true, code: 'WEBHOOK_NETWORK' });
  });
});

describe('send action', () => {
  it('POSTs signed JSON with a stable webhook-id', async () => {
    const { io, seen } = fakeIo(new Response('{"ok":true}', { status: 202 }));
    expect(await send.deliver(job(), CONN, io)).toEqual({ ok: true, ref: 'HTTP 202' });
    expect(await send.deliver(job(), CONN, io)).toMatchObject({ ok: true });
    const [first, second] = seen;
    expect(first?.headers['webhook-id']).toBe('job_ent_01:use_hook');
    expect(second?.headers['webhook-id']).toBe(first?.headers['webhook-id']);
    const body = JSON.parse(first?.body ?? '{}');
    expect(body).toEqual({
      type: 'entry.completed',
      form: 'frm_01',
      formRev: 3,
      entry: 'ent_01',
      answers: { q_name: 'Sam Example', q_email: 'sam@example.test' },
      labels: { q_name: 'Your name', q_email: 'Email' },
    });
    const ok = await verifyWebhook(
      CONN.secrets.signingSecret ?? '',
      {
        id: first?.headers['webhook-id'] ?? '',
        timestamp: first?.headers['webhook-timestamp'] ?? '',
        signature: first?.headers['webhook-signature'] ?? '',
      },
      first?.body ?? '',
    );
    expect(ok).toBe(true);
  });

  it('sends unsigned when the connection has no secret', async () => {
    const { io, seen } = fakeIo(new Response(null, { status: 200 }));
    await send.deliver(job(), { id: 'c', config: {}, secrets: { url: 'https://hooks.example.test/in' } }, io);
    expect(seen[0]?.headers['webhook-signature']).toBeUndefined();
  });

  it('returns results without personal data for every failure path', async () => {
    const answers = [
      new Response('{"error":"sam@example.test is invalid"}', { status: 422 }),
      new Response('Sam Example', { status: 500, headers: { 'retry-after': '5' } }),
      new Error('blocked fetch: Hostname resolves to a non-public IP address'),
      new TypeError('fetch failed'),
    ];
    for (const a of answers) {
      const r = await send.deliver(job(), CONN, fakeIo(a).io);
      expect(r.ok).toBe(false);
      expect(JSON.stringify(r)).not.toMatch(/sam@example\.test|Sam Example/);
    }
    expect(await send.deliver(job(), { id: 'c', config: {}, secrets: {} }, fakeIo(new Response()).io)).toMatchObject({
      code: 'CONNECTION_INVALID',
    });
  });
});
