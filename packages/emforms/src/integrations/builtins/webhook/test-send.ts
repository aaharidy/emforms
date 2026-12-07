/**
 * Webhook Connection Test
 *
 * "Test connection" POSTs one signed sample to the URL and says what came back (status and time, or why it failed).
 */

/**
 * Internal Dependencies
 */
import type { Conn, ConnectionTestResult, IntegrationIO } from '@emforms/sdk';
import { postWebhook } from './client';
import { checkWebhookUrl, type HostRule } from './verify';

/** How long the test waits for an answer. */
export const TEST_TIMEOUT_MS = 5_000;

/** Reason phrases for common statuses (HTTP/2 answers carry none). */
const REASONS: Record<number, string> = {
  400: 'Bad Request',
  401: 'Unauthorized',
  403: 'Forbidden',
  404: 'Not Found',
  405: 'Method Not Allowed',
  408: 'Request Timeout',
  410: 'Gone',
  413: 'Payload Too Large',
  415: 'Unsupported Media Type',
  422: 'Unprocessable Content',
  429: 'Too Many Requests',
  500: 'Internal Server Error',
  502: 'Bad Gateway',
  503: 'Service Unavailable',
  504: 'Gateway Timeout',
};

/** Sample body a receiver can tell apart from real entries (`type: "emforms.test"`). */
export function testPayload(): string {
  return JSON.stringify({
    type: 'emforms.test',
    form: 'frm_test',
    formRev: 0,
    entry: 'ent_test',
    answers: { q_email: 'sam@example.test' },
    labels: { q_email: 'Email' },
  });
}

/** Turns a thrown `ctx.http` error into a clear message about the host. */
export function testFailure(error: unknown, host: string): ConnectionTestResult {
  const name = error instanceof Error ? error.name : '';
  const text = error instanceof Error ? error.message : String(error);
  if (name === 'TimeoutError' || name === 'AbortError') {
    return {
      ok: false,
      code: 'WEBHOOK_TIMEOUT',
      error: `No answer from ${host} in ${TEST_TIMEOUT_MS / 1000} seconds.`,
    };
  }
  if (/non-public|internal hosts|wildcard DNS|Scheme|Only HTTPS|is not allowed to fetch/i.test(text)) {
    return {
      ok: false,
      code: 'WEBHOOK_ADDRESS_REFUSED',
      error: `${host} points to a private or local address. Use a public https:// URL.`,
    };
  }
  if (/resolve hostname|no addresses|ENOTFOUND|getaddrinfo|NXDOMAIN/i.test(text)) {
    return {
      ok: false,
      code: 'WEBHOOK_DNS_FAILED',
      error: `Couldn't reach ${host}: the host name doesn't resolve. Check the URL.`,
    };
  }
  if (/Too many redirects/i.test(text)) {
    return { ok: false, code: 'WEBHOOK_REDIRECT', error: `${host} redirected too many times.` };
  }
  return { ok: false, code: 'WEBHOOK_NETWORK', error: `Couldn't reach ${host}. Check the URL and try again.` };
}

/** Message for a non-2xx answer. */
export function statusFailure(status: number, statusText: string): ConnectionTestResult {
  const reason = statusText || REASONS[status] || '';
  return {
    ok: false,
    code: status === 404 ? 'WEBHOOK_NOT_FOUND' : 'WEBHOOK_REJECTED',
    status,
    error: `The URL answered ${status}${reason ? ` ${reason}` : ''}. Check the URL in your receiver.`,
  };
}

/** Sends one signed sample to the connection's URL. 1 subrequest. */
export async function testWebhook(conn: Conn, io: IntegrationIO, rule?: HostRule): Promise<ConnectionTestResult> {
  const check = checkWebhookUrl(conn.secrets.url, rule);
  if (!check.ok) return check;
  const started = Date.now();
  let res: Response;
  try {
    res = await postWebhook(io, {
      url: conn.secrets.url ?? '',
      id: `test_${crypto.randomUUID()}`,
      timestamp: Math.floor(started / 1000),
      body: testPayload(),
      secret: conn.secrets.signingSecret ?? null,
      timeoutMs: TEST_TIMEOUT_MS,
    });
  } catch (error) {
    return testFailure(error, check.account);
  }
  res.body?.cancel().catch(() => undefined);
  const ms = Math.max(0, Date.now() - started);
  if (res.status >= 200 && res.status < 300) return { ok: true, account: check.account, status: res.status, ms };
  return statusFailure(res.status, res.statusText);
}
