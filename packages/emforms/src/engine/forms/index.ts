/**
 * Form Use Cases (admin lane routes call these)
 *
 * Create, save draft (versioned CAS, 3 retries), publish (immutable revision + slug claim), close / reopen.
 */

/**
 * External Dependencies
 */
import { ulid } from 'ulidx';

/**
 * Internal Dependencies
 */
import {
  CURRENT_SCHEMA_VERSION,
  createEmptyDefinition,
  defaultFormSettings,
  DOC_ID_PREFIX,
  type FormDefinition,
  type FormDoc,
  type FormRevision,
  type FormSettings,
  type FormStatus,
} from '@emforms/schema';
import type { AddonSettingsIssue, EngineDeps } from '@/engine/deps';
import { iso } from '@/engine/time';

/** Slug rule: lower-case words with dashes. */
export const SLUG_PATTERN = /^[a-z0-9](?:[a-z0-9-]{0,62}[a-z0-9])?$/;

/** Result of a form write. `INVALID_SETTINGS` carries the add-on issues (`settings.validate`). */
export type FormWrite =
  | { ok: true; id: string; doc: FormDoc }
  | { ok: false; code: 'NOT_FOUND' | 'CONFLICT' | 'SLUG_TAKEN' | 'BAD_SLUG' }
  | { ok: false; code: 'INVALID_SETTINGS'; issues: AddonSettingsIssue[] };

/** An empty definition. */
export function emptyDefinition(): FormDefinition {
  return createEmptyDefinition();
}

/** Default private settings. */
export function defaultSettings(): FormSettings {
  return defaultFormSettings();
}

/** Creates a draft form. DB: 1. */
export async function createForm(
  deps: EngineDeps,
  input: { title: string; slug: string; definition?: FormDefinition; settings?: FormSettings },
): Promise<FormWrite> {
  if (!SLUG_PATTERN.test(input.slug)) return { ok: false, code: 'BAD_SLUG' };
  const now = iso(deps.clock.now());
  const id = `${DOC_ID_PREFIX.form}${ulid(deps.clock.now())}`;
  const doc: FormDoc = {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    slug: input.slug,
    title: input.title.slice(0, 200),
    status: 'draft',
    publishedRev: null,
    draft: input.definition ?? emptyDefinition(),
    settings: input.settings ?? defaultSettings(),
    createdAt: now,
    updatedAt: now,
    publishedAt: null,
  };
  return (await deps.repo.forms.save(id, doc, null)) ? { ok: true, id, doc } : { ok: false, code: 'CONFLICT' };
}

/** Applies a change with versioned CAS and 3 retries. DB: 2 per try. */
async function mutate(deps: EngineDeps, id: string, change: (doc: FormDoc) => FormDoc | null): Promise<FormWrite> {
  for (let i = 0; i < 3; i++) {
    const hit = await deps.repo.forms.getVersioned(id);
    if (!hit) return { ok: false, code: 'NOT_FOUND' };
    const next = change(structuredClone(hit.doc));
    if (!next) return { ok: true, id, doc: hit.doc };
    next.updatedAt = iso(deps.clock.now());
    if (await deps.repo.forms.save(id, next, hit.revision)) return { ok: true, id, doc: next };
  }
  return { ok: false, code: 'CONFLICT' };
}

/**
 * Saves the builder draft and settings. DB: 2 (+1 form read and the add-on checks when settings change).
 * New settings go through every add-on's `settings.validate` first; any issue refuses the save.
 */
export async function saveFormDraft(
  deps: EngineDeps,
  id: string,
  patch: { title?: string; draft?: FormDefinition; settings?: FormSettings },
): Promise<FormWrite> {
  if (patch.settings) {
    const current = patch.draft ? null : await deps.repo.forms.get(id);
    const definition = patch.draft ?? current?.draft;
    if (!definition) return { ok: false, code: 'NOT_FOUND' };
    const issues = await deps.hooks.validateSettings({ formId: id, definition, settings: patch.settings });
    if (issues.length) return { ok: false, code: 'INVALID_SETTINGS', issues };
  }
  return mutate(deps, id, (doc) => ({
    ...doc,
    ...(patch.title !== undefined ? { title: patch.title.slice(0, 200) } : {}),
    ...(patch.draft ? { draft: patch.draft } : {}),
    ...(patch.settings ? { settings: patch.settings } : {}),
  }));
}

/** Publishes the draft as revision N+1 and claims the slug. DB: 5–6. */
export async function publishForm(deps: EngineDeps, id: string): Promise<FormWrite> {
  const current = await deps.repo.forms.get(id);
  if (!current) return { ok: false, code: 'NOT_FOUND' };
  if (!(await deps.repo.forms.claimSlug(current.slug, id))) return { ok: false, code: 'SLUG_TAKEN' };
  const rev = (current.publishedRev ?? 0) + 1;
  const now = iso(deps.clock.now());
  const revision: FormRevision = {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    formId: id,
    rev,
    createdAt: now,
    definition: current.draft,
    spam: { ...current.settings.spam },
  };
  if (!(await deps.repo.revisions.insert(revision))) return { ok: false, code: 'CONFLICT' };
  return mutate(deps, id, (doc) =>
    (doc.publishedRev ?? 0) >= rev
      ? null
      : { ...doc, status: 'published', publishedRev: rev, publishedAt: doc.publishedAt ?? now },
  );
}

/** Closes or reopens a published form. DB: 2. */
export function setFormStatus(deps: EngineDeps, id: string, status: Exclude<FormStatus, 'draft'>): Promise<FormWrite> {
  return mutate(deps, id, (doc) => (doc.publishedRev === null || doc.status === status ? null : { ...doc, status }));
}
