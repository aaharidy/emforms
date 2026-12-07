/**
 * Test Send
 *
 * Runs the real `deliver()` once, outside the outbox, with the latest real entry of the form (last 30 days) or a
 * sample made from the questions. The result is shown, not stored, and counts against the rate limit.
 */

/**
 * Internal Dependencies
 */
import { type Answers, type EntryDoc, type FormDefinition, type IntegrationUse, isPiiByDefault } from '@emforms/schema';
import type { CheckView, DeliveryJob } from '@emforms/sdk';
import type { FormsRepository } from '@/engine/ports';
import { labelsOf } from '@/engine/outbox';
import { DAY_MS, iso } from '@/engine/time';
import { deliverOnce, type RunnerPorts } from '@/integrations/runner';
import { randomToken } from '@/security';

/** Sample answer per field type (made-up data). */
function sampleFor(field: FormDefinition['fields'][number]): Answers[string] | undefined {
  const s = field.settings as { options?: Array<{ id: string }>; multiple?: boolean; min?: number };
  switch (field.type) {
    case 'core/email':
      return 'sam@example.test';
    case 'core/phone':
      return '+15550100';
    case 'core/url':
      return 'https://www.example.test';
    case 'core/number':
    case 'core/rating':
    case 'core/scale':
      return s.min ?? 3;
    case 'core/nps':
      return 9;
    case 'core/date':
      return '2026-11-15';
    case 'core/yes_no':
    case 'core/consent':
      return true;
    case 'core/choice': {
      const first = s.options?.[0]?.id;
      if (!first) return undefined;
      return s.multiple ? [first] : first;
    }
    case 'core/short_text':
    case 'core/long_text':
    case 'core/hidden':
      return 'Sample answer';
    default:
      return undefined;
  }
}

/** Answers made from the questions. */
export function sampleAnswers(def: FormDefinition): Answers {
  const out: Answers = {};
  for (const f of def.fields) {
    const v = sampleFor(f);
    if (v !== undefined) out[f.id] = v;
  }
  return out;
}

/** Latest stored entry of the form within 30 days (new, then read). DB: 1–2. */
async function latestEntry(
  repo: FormsRepository,
  formId: string,
  now: number,
): Promise<{ id: string; doc: EntryDoc } | null> {
  const window = { from: iso(now - 30 * DAY_MS), to: iso(now + 60_000) };
  for (const status of ['new', 'read'] as const) {
    const page = await repo.entries.page({ formId, status, limit: 1, ...window });
    const first = page.items[0];
    if (first) return first;
  }
  return null;
}

/** Answers without personal-data fields. */
function withoutPii(def: FormDefinition, answers: Answers): Answers {
  const pii = new Set(def.fields.filter((f) => f.pii ?? isPiiByDefault(f.type)).map((f) => f.id));
  return Object.fromEntries(Object.entries(answers).filter(([k]) => !pii.has(k)));
}

/** Sends one test delivery for a use (saved or still in the builder); `realEntries: false` = sample only. DB: 3–5 + the delivery. */
export async function testSend(
  ports: RunnerPorts,
  repo: FormsRepository,
  input: { formId: string; use: IntegrationUse; realEntries?: boolean },
): Promise<CheckView & { sample: boolean }> {
  const form = await repo.forms.get(input.formId);
  if (!form) return { ok: false, code: 'FORM_NOT_FOUND', message: 'This form was deleted.', sample: false };
  const now = ports.now();
  // A caller who may not see entries tests with sample answers only.
  const entry = input.realEntries === false ? null : await latestEntry(repo, input.formId, now);
  const revision = entry ? await repo.revisions.get(input.formId, entry.doc.formRev) : null;
  const def = revision?.definition ?? form.draft;
  const raw = entry && revision ? entry.doc.answers : sampleAnswers(def);
  const job: DeliveryJob = {
    deliveryId: `test_${randomToken(9)}:${input.use.id}`,
    entryId: entry?.id ?? 'ent_test',
    formId: input.formId,
    formRev: revision?.rev ?? form.publishedRev ?? 0,
    use: input.use,
    answers: input.use.excludePii ? withoutPii(def, raw) : raw,
    labels: labelsOf(def),
    mapped: null,
  };
  const result = await deliverOnce(ports, job, false);
  const sample = !(entry && revision);
  if (result.ok) return { ok: true, ...(result.ref ? { ref: result.ref } : {}), sample };
  return { ok: false, code: result.code, message: result.message, retry: result.retry, sample };
}
