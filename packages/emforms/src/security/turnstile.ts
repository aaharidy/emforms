/**
 * Turnstile Verify
 *
 * Server check through `ctx.http` (3 subrequests: 2 DoH + the call). Fails closed.
 */

/**
 * Internal Dependencies
 */
import type { Http } from '@/engine/ports';

/** Cloudflare siteverify endpoint. */
const SITEVERIFY = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';

/** Verifies one Turnstile response; false on any error. */
export async function verifyTurnstile(
  http: Http | null,
  secret: string | null,
  response: string,
  ip: string | null,
): Promise<boolean> {
  if (!http || !secret || !response || response.length > 2048) return false;
  const body = new URLSearchParams({ secret, response, ...(ip ? { remoteip: ip } : {}) });
  try {
    const res = await http.fetch(SITEVERIFY, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: body.toString(),
      signal: AbortSignal.timeout(10_000),
    });
    const data = (await res.json()) as { success?: unknown };
    return data.success === true;
  } catch {
    return false;
  }
}
