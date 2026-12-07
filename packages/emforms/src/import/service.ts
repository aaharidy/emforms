/**
 * Import Use Cases (official forms plugin → emforms)
 *
 * The browser reads the official plugin's own routes in the admin session and posts the JSON here: a dry run
 * (nothing written), then one form at a time (always a draft), then entries in small batches. Re-running is safe:
 * KV `state:import:emdash-forms:<sourceId>` remembers the form, and entry ids are derived from the source id.
 */

/**
 * Internal Dependencies
 */
import {
  CURRENT_SCHEMA_VERSION,
  type EntryDoc,
  type FormDefinition,
  type FormDoc,
  parseFormDefinition,
  parseFormSettings,
  type SchemaIssue,
} from '@emforms/schema';
import { statusKey } from '@/engine/counters';
import type { EngineDeps } from '@/engine/deps';
import { createForm } from '@/engine/forms';
import { rescanForm } from '@/engine/retention';
import { subjectHashOf } from '@/engine/submit/entry';
import { dayKey, iso } from '@/engine/time';
import { jsEntryId } from '@/security';
import { ImportError } from './errors';
import { mapEntry } from './official/map-entry';
import { type FieldMap, issueNotes, type MappedForm, mapForm } from './official/map-form';
import { OFFICIAL_PLUGIN_ID, type OfficialForm, type OfficialSubmission } from './official/source';
import type { FormReport } from './report';

/** Max submissions per entries call (keeps one request under D1's 50 queries). */
export const ENTRY_BATCH = 10;

/** What KV keeps per imported form. */
export interface ImportRecord {
  /** emforms form id. */
  formId: string;
  /** Field map for entries. */
  map: FieldMap;
  /** Retention of the form, for `expiresAt`. */
  retentionDays: number | null;
  /** First import time. */
  at: string;
}

/** KV state name of one imported form. */
export function recordName(sourceId: string): string {
  return `import:${OFFICIAL_PLUGIN_ID}:${sourceId}`;
}

/** Shape and semantic issues of a mapped form (draft mode). */
function problems(m: MappedForm): SchemaIssue[] {
  const def = parseFormDefinition(m.definition, { mode: 'draft' });
  if (!def.ok) return def.issues;
  const settings = parseFormSettings(m.settings, def.value, { mode: 'draft' });
  return settings.ok ? [] : settings.issues.map((i) => ({ ...i, path: ['settings', ...i.path] }));
}

/** A slug no other emforms form uses: the source slug, else `-2`, `-3`… */
function freeSlug(source: string, used: Set<string>): string {
  const base = (
    source
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'form'
  ).slice(0, 58);
  for (let n = 1; n < 1000; n++) {
    const s = n === 1 ? base : `${base}-${n}`;
    if (!used.has(s)) return s;
  }
  return `form-${Date.now()}`;
}

/** Builds the dry-run report for every form. Writes nothing. DB: 1 + 1 per form. */
export async function dryRun(deps: EngineDeps, forms: OfficialForm[]): Promise<FormReport[]> {
  const used = new Set((await deps.repo.forms.listAll()).map((f) => f.doc.slug));
  const out: FormReport[] = [];
  for (const form of forms) {
    const m = mapForm(form);
    const issues = problems(m);
    const record = await deps.repo.shortLived.getState<ImportRecord>(recordName(form.id));
    const slug = freeSlug(form.slug, used);
    used.add(slug);
    out.push({
      sourceId: form.id,
      name: form.name,
      sourceSlug: form.slug,
      slug,
      entries: form.submissionCount,
      importedAs: record?.formId ?? null,
      ok: issues.length === 0,
      fields: m.fields.map((f) => ({
        name: f.name,
        label: f.label,
        from: f.from,
        to: f.field?.type ?? null,
        id: f.field?.id ?? null,
        notes: f.notes,
      })),
      notes: [...m.notes, ...issueNotes(issues)],
    });
  }
  return out;
}

/** Writes revision 1 (an archive of the mapped definition) so entries can point at it; the form stays a draft. DB: 3–5. */
async function ensureRevision(deps: EngineDeps, formId: string, m: MappedForm): Promise<void> {
  await deps.repo.revisions.insert({
    schemaVersion: CURRENT_SCHEMA_VERSION,
    formId,
    rev: 1,
    createdAt: iso(deps.clock.now()),
    definition: m.definition,
    spam: { ...m.settings.spam },
  });
  for (let i = 0; i < 3; i++) {
    const hit = await deps.repo.forms.getVersioned(formId);
    if (!hit || hit.doc.publishedRev !== null) return;
    const doc: FormDoc = { ...hit.doc, publishedRev: 1, updatedAt: iso(deps.clock.now()) };
    if (await deps.repo.forms.save(formId, doc, hit.revision)) return;
  }
  throw new ImportError('IMPORT_CONFLICT', 'The form changed during the import. Run the import again.', 409);
}

/** Imports one form as a draft (or finds the earlier import). DB: about 4, +5 with entries. */
export async function importForm(
  deps: EngineDeps,
  form: OfficialForm,
  withEntries: boolean,
): Promise<{ formId: string; created: boolean; slug: string }> {
  const m = mapForm(form);
  const issues = problems(m);
  if (issues.length)
    throw new ImportError('IMPORT_INVALID', `"${form.name}" cannot be imported: ${issues[0]?.message ?? ''}`, 422);
  const name = recordName(form.id);
  const known = await deps.repo.shortLived.getState<ImportRecord>(name);
  let existing = known ? await deps.repo.forms.get(known.formId) : null;
  let formId = known?.formId ?? '';
  let created = false;
  if (!existing) {
    const used = new Set((await deps.repo.forms.listAll()).map((f) => f.doc.slug));
    const title = (form.name || form.slug || 'Imported form').slice(0, 200);
    const w = await createForm(deps, {
      title,
      slug: freeSlug(form.slug, used),
      definition: m.definition,
      settings: m.settings,
    });
    if (!w.ok) throw new ImportError('IMPORT_CONFLICT', 'The form could not be saved. Run the import again.', 409);
    formId = w.id;
    existing = w.doc;
    created = true;
  }
  const record: ImportRecord = {
    formId,
    map: m.map,
    retentionDays: m.settings.retentionDays,
    at: known?.at ?? iso(deps.clock.now()),
  };
  await deps.repo.shortLived.setState(name, record);
  if (withEntries) await ensureRevision(deps, formId, m);
  return { formId, created, slug: existing.slug };
}

/** Result of one entries batch. */
export interface EntriesResult {
  /** New entries written. */
  imported: number;
  /** Already imported earlier (same source id). */
  duplicates: number;
  /** File answers left in the media library. */
  filesLeft: number;
  /** Answers of fields that were not imported. */
  unmapped: number;
  /** Notes dropped. */
  notesDropped: number;
}

/** Email answer used for the subject hash (first email field, like a fresh entry). */
function subjectEmail(def: FormDefinition, answers: EntryDoc['answers']): string | null {
  const field = def.fields.find((f) => f.type === 'core/email' && typeof answers[f.id] === 'string');
  return field ? String(answers[field.id]) : null;
}

/**
 * Lowers the form's `createdAt` to its oldest imported entry, so the inbox, retention and form delete (which all
 * start at `createdAt`) see old entries. DB: 0 when nothing is older, else 2–4.
 */
async function coverOldest(deps: EngineDeps, formId: string, oldest: string | null): Promise<void> {
  if (!oldest) return;
  for (let i = 0; i < 3; i++) {
    const hit = await deps.repo.forms.getVersioned(formId);
    if (!hit || hit.doc.createdAt <= oldest) break;
    if (await deps.repo.forms.save(formId, { ...hit.doc, createdAt: oldest }, hit.revision)) break;
  }
  await rescanForm(deps, formId);
}

/** Imports up to 10 submissions of an imported form. DB: ≤ 5 + 1 per entry + 1–3 per day touched (+2–4 old dates). */
export async function importEntries(
  deps: EngineDeps,
  sourceFormId: string,
  subs: OfficialSubmission[],
): Promise<EntriesResult> {
  const record = await deps.repo.shortLived.getState<ImportRecord>(recordName(sourceFormId));
  if (!record) throw new ImportError('IMPORT_FORM_FIRST', 'Import this form first, then its entries.', 409);
  const revision = await deps.repo.revisions.get(record.formId, 1);
  if (!revision) {
    throw new ImportError('IMPORT_FORM_FIRST', 'Import this form again with "Include entries" turned on.', 409);
  }
  const res: EntriesResult = { imported: 0, duplicates: 0, filesLeft: 0, unmapped: 0, notesDropped: 0 };
  const perDay = new Map<string, Record<string, number>>();
  let oldest: string | null = null;
  for (const sub of subs.slice(0, ENTRY_BATCH)) {
    if (sub.formId !== sourceFormId) continue;
    const { doc, left } = mapEntry(sub, record.formId, record.map, record.retentionDays);
    // Same "find my data" hash as a fresh entry, so GDPR export/erase finds imported people too.
    const email = subjectEmail(revision.definition, doc.answers);
    if (email) doc.subjectHash = await subjectHashOf(deps, email);
    const id = await jsEntryId(deps.keys, record.formId, `import:${OFFICIAL_PLUGIN_ID}:${sub.id}`);
    if (!(await deps.repo.entries.insertOnce(id, doc))) {
      res.duplicates += 1;
      continue;
    }
    res.imported += 1;
    if (!oldest || doc.createdAt < oldest) oldest = doc.createdAt;
    res.filesLeft += left.files;
    res.unmapped += left.unmapped;
    if (left.note) res.notesDropped += 1;
    const day = dayKey(Date.parse(doc.createdAt));
    const delta = perDay.get(day) ?? {};
    const key = statusKey(doc.status) ?? 'e_new';
    delta[key] = (delta[key] ?? 0) + 1;
    delta.completes = (delta.completes ?? 0) + 1;
    perDay.set(day, delta);
  }
  for (const [day, delta] of perDay) await deps.repo.counters.increment(record.formId, day, delta);
  await coverOldest(deps, record.formId, oldest);
  return res;
}
