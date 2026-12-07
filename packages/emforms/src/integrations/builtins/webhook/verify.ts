/**
 * Webhook URL Check
 *
 * Cheap and local (no request): https only, no credentials, no private or local hosts, optional preset host rule.
 * `ctx.http` still runs the full SSRF guard on every delivery.
 */

/**
 * Internal Dependencies
 */
import type { VerifyResult } from '@emforms/sdk';

/** Host rule of a preset (Zapier, Make). */
export interface HostRule {
  /** Allowed exact hosts or `*.suffix` patterns. */
  hosts: string[];
  /** Message when the host does not match. */
  message: string;
}

/** Longest URL accepted. */
const MAX_URL = 2048;

/** Private, loopback, link-local and CGNAT IPv4 ranges. */
const PRIVATE_V4 =
  /^(0|10|127)\.|^169\.254\.|^172\.(1[6-9]|2\d|3[01])\.|^192\.168\.|^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./;

/** True for hosts that never leave the machine or the LAN. */
function isLocalHost(host: string): boolean {
  const h = host.toLowerCase().replace(/\.$/, '');
  if (h === 'localhost' || /\.(localhost|local|internal|lan|home\.arpa)$/.test(h)) return true;
  if (h.startsWith('[')) return true;
  return /^\d+\.\d+\.\d+\.\d+$/.test(h) ? PRIVATE_V4.test(h) : /^\d+$|^0x/i.test(h);
}

/** True when the host matches one pattern. */
function hostMatches(host: string, pattern: string): boolean {
  return pattern.startsWith('*.') ? host.endsWith(pattern.slice(1)) : host === pattern;
}

/** Checks a webhook URL; the account label is its host. */
export function checkWebhookUrl(raw: string | undefined, rule?: HostRule): VerifyResult {
  const text = (raw ?? '').trim();
  if (!text) return { ok: false, code: 'WEBHOOK_URL_MISSING', error: 'Enter the webhook URL.' };
  if (text.length > MAX_URL) return { ok: false, code: 'WEBHOOK_URL_INVALID', error: 'The URL is too long.' };
  let url: URL;
  try {
    url = new URL(text);
  } catch {
    return { ok: false, code: 'WEBHOOK_URL_INVALID', error: 'This is not a valid URL.' };
  }
  if (url.protocol !== 'https:') {
    return { ok: false, code: 'WEBHOOK_URL_NOT_HTTPS', error: 'The URL must start with https://.' };
  }
  if (url.username || url.password) {
    return { ok: false, code: 'WEBHOOK_URL_INVALID', error: 'Remove the user name and password from the URL.' };
  }
  if (isLocalHost(url.hostname)) {
    return {
      ok: false,
      code: 'WEBHOOK_ADDRESS_REFUSED',
      error: 'Private network and local addresses are refused. Use a public https:// URL.',
    };
  }
  const host = url.hostname.toLowerCase();
  if (rule && !rule.hosts.some((p) => hostMatches(host, p))) {
    return { ok: false, code: 'WEBHOOK_URL_WRONG_HOST', error: rule.message };
  }
  return { ok: true, account: host };
}
