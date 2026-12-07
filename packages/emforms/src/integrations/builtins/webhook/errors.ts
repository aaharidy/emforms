/**
 * Webhook Error Mapping
 *
 * HTTP status or thrown error → `DeliveryResult`. Never echoes the receiver's body (it may hold the payload).
 */

/**
 * Internal Dependencies
 */
import type { DeliveryResult } from '@emforms/sdk';

/** A permanent failure. */
function stop(code: string, message: string): DeliveryResult {
  return { ok: false, retry: false, code, message };
}

/** A failure worth retrying. */
function again(code: string, message: string, retryAfterMs?: number): DeliveryResult {
  return { ok: false, retry: true, code, message, ...(retryAfterMs !== undefined ? { retryAfterMs } : {}) };
}

/** Parses `Retry-After` (seconds or HTTP date) to ms; undefined when absent or bad. */
export function parseRetryAfter(header: string | null, now: number): number | undefined {
  if (!header) return undefined;
  const secs = Number(header);
  const ms = Number.isFinite(secs) ? secs * 1000 : Date.parse(header) - now;
  return Number.isFinite(ms) && ms > 0 ? Math.min(ms, 86_400_000) : undefined;
}

/** Maps a receiver response. */
export function fromStatus(status: number, retryAfter: string | null, now: number): DeliveryResult {
  if (status >= 200 && status < 300) return { ok: true, ref: `HTTP ${status}` };
  const wait = parseRetryAfter(retryAfter, now);
  if (status === 429) return again('WEBHOOK_RATE_LIMITED', 'The receiver asked to slow down (429)', wait ?? 60_000);
  if (status === 408 || status === 425) return again('WEBHOOK_TIMEOUT', `The receiver timed out (${status})`);
  if (status >= 500) return again('WEBHOOK_SERVER_ERROR', `The receiver failed (${status})`, wait);
  if (status === 410) return stop('WEBHOOK_GONE', 'The webhook URL was removed (410)');
  if (status === 401 || status === 403) return stop('WEBHOOK_REFUSED', `The receiver refused the request (${status})`);
  if (status === 404) return stop('WEBHOOK_NOT_FOUND', 'The webhook URL was not found (404)');
  if (status === 413) return stop('WEBHOOK_TOO_LARGE', 'The entry is too large for the receiver (413)');
  if (status >= 300 && status < 400)
    return stop('WEBHOOK_REDIRECT', `The receiver answered with a redirect (${status})`);
  return stop('WEBHOOK_REJECTED', `The receiver rejected the entry (${status})`);
}

/** Maps an error thrown by `ctx.http` (SSRF guard, DNS, timeout, network). */
export function fromThrown(error: unknown): DeliveryResult {
  const name = error instanceof Error ? error.name : '';
  const text = error instanceof Error ? error.message : String(error);
  if (name === 'TimeoutError' || name === 'AbortError') {
    return again('WEBHOOK_TIMEOUT', 'The receiver did not answer in time');
  }
  if (/non-public|internal hosts|wildcard DNS|Scheme|Only HTTPS|is not allowed to fetch/i.test(text)) {
    return stop('WEBHOOK_ADDRESS_REFUSED', 'Private, local and non-HTTPS addresses are refused');
  }
  if (/resolve hostname|no addresses/i.test(text)) {
    return again('WEBHOOK_DNS_FAILED', 'The webhook host could not be found');
  }
  if (/Too many redirects/i.test(text)) return stop('WEBHOOK_REDIRECT', 'The receiver redirected too many times');
  return again('WEBHOOK_NETWORK', 'The receiver could not be reached');
}
