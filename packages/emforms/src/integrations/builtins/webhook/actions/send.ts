/**
 * Send Action
 *
 * POSTs the entry as signed JSON. `webhook-id` = delivery id, so retries carry the same id.
 */

/**
 * Internal Dependencies
 */
import type { IntegrationAction } from '@emforms/sdk';
import { postWebhook } from '../client';
import { fromStatus, fromThrown } from '../errors';
import { webhookPayload } from '../payload';

/** The `send` action shared by every webhook-style preset. */
export const sendAction: IntegrationAction = {
  label: 'Send each entry',
  triggers: ['entry.completed', 'entry.restored'],
  calls: 1,
  /** Delivers once; results, never throws. */
  async deliver(job, conn, io) {
    const url = conn.secrets.url;
    if (!url) return { ok: false, retry: false, code: 'CONNECTION_INVALID', message: 'The connection has no URL' };
    const now = Date.now();
    let res: Response;
    try {
      res = await postWebhook(io, {
        url,
        id: job.deliveryId,
        timestamp: Math.floor(now / 1000),
        body: JSON.stringify(webhookPayload(job)),
        secret: conn.secrets.signingSecret ?? null,
      });
    } catch (error) {
      return fromThrown(error);
    }
    res.body?.cancel().catch(() => undefined);
    return fromStatus(res.status, res.headers.get('retry-after'), now);
  },
};
