/**
 * Webhook Client
 *
 * One signed JSON POST through `io.http` (core `ctx.http`: host check + SSRF guard, 3 subrequests).
 */

/**
 * Internal Dependencies
 */
import type { IntegrationIO } from '@emforms/sdk';
import { signWebhook } from './sign';

/** Call timeout (the core allows at most 15 s per call). */
export const WEBHOOK_TIMEOUT_MS = 10_000;

/** One outgoing delivery. */
export interface WebhookRequest {
  /** Receiver URL. */
  url: string;
  /** `webhook-id` (stable per delivery: retries reuse it, so receivers can drop duplicates). */
  id: string;
  /** Unix seconds. */
  timestamp: number;
  /** JSON body. */
  body: string;
  /** Signing secret, when the connection has one. */
  secret: string | null;
  /** Timeout override (the test send waits 5 s). */
  timeoutMs?: number;
}

/** Sends one delivery; throws what `ctx.http` throws (mapped by `errors.ts`). */
export async function postWebhook(io: IntegrationIO, req: WebhookRequest): Promise<Response> {
  const headers: Record<string, string> = {
    'content-type': 'application/json',
    'user-agent': 'emforms-webhooks/1',
    'webhook-id': req.id,
    'webhook-timestamp': String(req.timestamp),
  };
  const signature = req.secret ? await signWebhook(req.secret, req.id, req.timestamp, req.body) : null;
  if (signature) headers['webhook-signature'] = signature;
  return io.http.fetch(req.url, {
    method: 'POST',
    headers,
    body: req.body,
    signal: AbortSignal.timeout(req.timeoutMs ?? WEBHOOK_TIMEOUT_MS),
  });
}
