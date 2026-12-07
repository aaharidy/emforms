/**
 * Webhook Connection Test Tests (Node + workerd): delivered, DNS failure, non-2xx, timeout, local URL check
 */

/**
 * External Dependencies
 */
import { describe, expect, it } from 'vitest';

/**
 * Internal Dependencies
 */
import type { Conn, IntegrationIO } from '@emforms/sdk';
import { verifyWebhook } from './sign';
import { TEST_TIMEOUT_MS, testWebhook } from './test-send';

/** A made-up signing secret (tests only). */
const SECRET = `whsec_${btoa('emforms-test-signing-key-0123')}`;

/** Connection to a made-up receiver. */
const conn = (url = 'https://hooks.example.test/in'): Conn => ({
  id: 'con_test',
  config: {},
  secrets: { url, signingSecret: SECRET },
});

/** Fake IO: answers or throws; records the request. */
function fakeIo(answer: Response | Error): { io: IntegrationIO; seen: Array<{ init: RequestInit | undefined }> } {
  const seen: Array<{ init: RequestInit | undefined }> = [];
  const noop = () => undefined;
  return {
    seen,
    io: {
      log: { debug: noop, info: noop, warn: noop, error: noop },
      http: {
        fetch: async (_url, init) => {
          seen.push({ init });
          if (answer instanceof Error) throw answer;
          return answer;
        },
      },
    },
  };
}

/** An error with a given name, like the ones `ctx.http` throws. */
function named(name: string, message: string): Error {
  const e = new Error(message);
  e.name = name;
  return e;
}

describe('testWebhook', () => {
  it('posts one signed sample and reports status and time', async () => {
    const { io, seen } = fakeIo(new Response('ok', { status: 200 }));
    const out = await testWebhook(conn(), io);
    expect(out).toMatchObject({ ok: true, account: 'hooks.example.test', status: 200 });
    expect(out.ok && out.ms).toBeGreaterThanOrEqual(0);
    const init = seen[0]?.init;
    const headers = new Headers(init?.headers);
    const body = String(init?.body);
    expect(JSON.parse(body).type).toBe('emforms.test');
    expect(headers.get('webhook-id')).toMatch(/^test_/);
    const ok = await verifyWebhook(
      SECRET,
      {
        id: headers.get('webhook-id') ?? '',
        timestamp: headers.get('webhook-timestamp') ?? '',
        signature: headers.get('webhook-signature') ?? '',
      },
      body,
    );
    expect(ok).toBe(true);
  });

  it('says the host name does not resolve', async () => {
    const { io } = fakeIo(new TypeError('Could not resolve hostname hooks.example.test'));
    expect(await testWebhook(conn(), io)).toEqual({
      ok: false,
      code: 'WEBHOOK_DNS_FAILED',
      error: "Couldn't reach hooks.example.test: the host name doesn't resolve. Check the URL.",
    });
  });

  it('names the status of a non-2xx answer', async () => {
    const { io } = fakeIo(new Response('nope', { status: 404 }));
    expect(await testWebhook(conn(), io)).toMatchObject({
      ok: false,
      code: 'WEBHOOK_NOT_FOUND',
      status: 404,
      error: 'The URL answered 404 Not Found. Check the URL in your receiver.',
    });
  });

  it('gives up after the test timeout', async () => {
    const { io, seen } = fakeIo(named('TimeoutError', 'The operation was aborted due to timeout'));
    expect(await testWebhook(conn(), io)).toMatchObject({
      ok: false,
      code: 'WEBHOOK_TIMEOUT',
      error: `No answer from hooks.example.test in ${TEST_TIMEOUT_MS / 1000} seconds.`,
    });
    expect(seen[0]?.init?.signal).toBeInstanceOf(AbortSignal);
  });

  it('refuses a bad URL without a request', async () => {
    const { io, seen } = fakeIo(new Response('ok'));
    expect(await testWebhook(conn('http://hooks.example.test/x'), io)).toMatchObject({
      ok: false,
      code: 'WEBHOOK_URL_NOT_HTTPS',
    });
    expect(seen).toHaveLength(0);
  });
});
