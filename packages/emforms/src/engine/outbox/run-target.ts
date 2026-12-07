/**
 * Run One Outbox Target
 *
 * Emails go through the Mailer port; webhooks and integrations through the IntegrationRunner port. Results, not throws.
 */

/**
 * Internal Dependencies
 */
import type { EntryDoc, FormDoc, FormRevision, OutboxTarget } from '@emforms/schema';
import type { DeliveryResult } from '@emforms/sdk';
import type { DeliveryOutcome, EngineDeps } from '@/engine/deps';
import { autoresponderMessage, notificationMessages } from './email';
import { labelsOf } from './text';

/** What a target run needs. */
export interface TargetScope {
  /** Outbox doc id. */
  jobId: string;
  /** Entry id. */
  entryId: string;
  /** Entry. */
  entry: EntryDoc;
  /** Form (private settings). */
  form: FormDoc;
  /** Revision answered. */
  revision: FormRevision;
}

/** A permanent failure. */
function fail(code: string, message: string): DeliveryResult {
  return { ok: false, retry: false, code, message };
}

/** Sends the emails of one email target. */
async function runEmail(deps: EngineDeps, t: OutboxTarget, s: TargetScope): Promise<DeliveryResult> {
  if (!deps.mailer.available) return fail('NO_EMAIL_PROVIDER', 'No email provider is configured');
  const messages =
    t.id === 'autoresponder'
      ? [autoresponderMessage(s.form, s.revision, s.entry, deps.config.replyTo)].filter((m) => m !== null)
      : notificationMessages(Number(t.id.slice('notify_'.length)), s.form, s.revision, s.entryId, s.entry, deps.config);
  if (messages.length === 0) return fail('EMAIL_NO_RECIPIENT', 'No valid recipient');
  try {
    for (const m of messages) await deps.mailer.send(m);
    return { ok: true };
  } catch {
    return { ok: false, retry: true, code: 'EMAIL_SEND_FAILED', message: 'The email provider failed' };
  }
}

/** Answers without PII fields (when the use asks for it). */
function payloadAnswers(s: TargetScope, excludePii: boolean): EntryDoc['answers'] {
  if (!excludePii) return s.entry.answers;
  const pii = new Set(
    s.revision.definition.fields
      .filter((f) => f.pii ?? ['core/email', 'core/phone', 'core/file'].includes(f.type))
      .map((f) => f.id),
  );
  return Object.fromEntries(Object.entries(s.entry.answers).filter(([k]) => !pii.has(k)));
}

/** Runs one target once. */
export async function runTarget(deps: EngineDeps, t: OutboxTarget, s: TargetScope): Promise<DeliveryOutcome> {
  if (t.kind === 'email') return runEmail(deps, t, s);
  const use = s.form.settings.integrations.find((u) => u.id === t.id);
  if (!use?.enabled) return fail('INTEGRATION_REMOVED', 'The integration was removed from the form');
  try {
    return await deps.integrations.deliver({
      deliveryId: `${s.jobId}:${t.id}`,
      entryId: s.entryId,
      formId: s.entry.formId,
      formRev: s.entry.formRev,
      use,
      answers: payloadAnswers(s, use.excludePii === true),
      labels: labelsOf(s.revision.definition),
      mapped: null,
    });
  } catch {
    return { ok: false, retry: true, code: 'INTEGRATION_FAILED', message: 'The integration failed' };
  }
}

/** Outbound calls a target makes (for the subrequest budget). */
export function targetCalls(deps: EngineDeps, t: OutboxTarget, form: FormDoc): number {
  if (t.kind === 'email') {
    if (t.id === 'autoresponder') return 1;
    return Math.max(1, form.settings.notify[Number(t.id.slice('notify_'.length))]?.to.length ?? 1);
  }
  const use = form.settings.integrations.find((u) => u.id === t.id);
  return use ? Math.max(1, deps.integrations.calls(use)) : 0;
}
