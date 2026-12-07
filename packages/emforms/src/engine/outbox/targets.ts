/**
 * Outbox Targets + Enqueue
 *
 * One outbox doc per entry (`job_<entryId>`) with every side effect as a target. Spam entries get none.
 */

/**
 * Internal Dependencies
 */
import type { Answers, FormDoc, FormRevision, OutboxJob, OutboxTarget } from '@emforms/schema';
import { DOC_ID_PREFIX } from '@emforms/schema';
import type { EngineDeps } from '@/engine/deps';
import { iso } from '@/engine/time';

/** Loose email check for the autoresponder address. */
const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,253}\.[^\s@.]{2,63}$/;

/** A pending target. */
function target(kind: OutboxTarget['kind'], id: string): OutboxTarget {
  return { kind, id, attempt: 0, state: 'pending', deferrals: 0 };
}

/** Outbox doc id of an entry. */
export function jobId(entryId: string): string {
  return `${DOC_ID_PREFIX.job}${entryId}`;
}

/** Builds the targets of one entry from the private settings. */
export function buildTargets(form: FormDoc, revision: FormRevision, answers: Answers, extra: string[]): OutboxTarget[] {
  const s = form.settings;
  const out: OutboxTarget[] = [];
  s.notify.forEach((rule, i) => {
    if (rule.to.length) out.push(target('email', `notify_${i}`));
  });
  const ar = s.autoresponder;
  const to = ar ? answers[ar.toField] : undefined;
  const isEmailField = revision.definition.fields.some((f) => f.id === ar?.toField && f.type === 'core/email');
  if (ar && isEmailField && typeof to === 'string' && EMAIL.test(to)) out.push(target('email', 'autoresponder'));
  for (const use of s.integrations) {
    if (use.enabled) out.push(target(use.integration === 'core/webhook' ? 'webhook' : 'integration', use.id));
  }
  for (const id of extra) if (!out.some((t) => t.id === id)) out.push(target('integration', id));
  return out;
}

/** Writes the outbox doc; null when the entry has no side effects. DB: 1 (0 without targets). */
export async function enqueue(
  deps: EngineDeps,
  entryId: string,
  formId: string,
  targets: OutboxTarget[],
): Promise<{ id: string; job: OutboxJob } | null> {
  if (targets.length === 0) return null;
  const now = iso(deps.clock.now());
  const job: OutboxJob = { entryId, formId, state: 'pending', runAt: now, targets, createdAt: now };
  const id = jobId(entryId);
  await deps.repo.outbox.put(id, job);
  return { id, job };
}
