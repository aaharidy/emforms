/**
 * Webhook Payload
 *
 * Full entry as JSON: answers keyed by field id, a `labels` map and `formRev`. Pro mapping adds `fields`.
 */

/**
 * Internal Dependencies
 */
import type { DeliveryJob } from '@emforms/sdk';

/** JSON body sent to webhook-style receivers. */
export interface WebhookPayload {
  /** Event, e.g. `entry.completed`. */
  type: string;
  /** Form id. */
  form: string;
  /** Revision answered. */
  formRev: number;
  /** Entry id. */
  entry: string;
  /** Answers by field id. */
  answers: DeliveryJob['answers'];
  /** Question text by field id. */
  labels: Record<string, string>;
  /** Mapped values (Pro mapping), when set. */
  fields?: Record<string, unknown>;
}

/** Builds the body of one delivery. */
export function webhookPayload(job: DeliveryJob): WebhookPayload {
  const labels = Object.fromEntries(Object.entries(job.labels).filter(([id]) => id in job.answers));
  return {
    type: job.trigger ?? 'entry.completed',
    form: job.formId,
    formRev: job.formRev,
    entry: job.entryId,
    answers: job.answers,
    labels,
    ...(job.mapped ? { fields: job.mapped } : {}),
  };
}
