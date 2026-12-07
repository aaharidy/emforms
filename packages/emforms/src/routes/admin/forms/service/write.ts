/**
 * Forms: Write Use Cases
 */

/**
 * Internal Dependencies
 */
import { createEmptyDefinition, SLUG_PATTERN } from '@emforms/schema';
import type { FormDefinition, FormDoc, FormMode, FormSettings, FormStatus } from '@emforms/schema';
import { AdminValidationError, ConflictError, NotFoundError, SlugTakenError } from '@/routes/admin/shared/errors';
import type { AdminRepository, Versioned } from '@/routes/admin/shared/repo-types';
import type { AdminSettings } from '@/routes/admin/shared/settings';
import type { CatalogTemplate, SaveResult } from '@/routes/admin/types';
import { ForbiddenRoleError } from '@/engine';
import { createForm as engineCreateForm, setFormStatus } from '@/engine/forms';
import type { EngineDeps } from '@/engine/deps';
import { assertTemplateUsable } from '../catalog';
import { checkForm } from '../validate';
import { defaultSettings, slugify, uniqueSlug } from './defaults';
import { assertAddonSettings } from './settings-check';

/** Reads a form for a write and checks the client's revision. */
export async function loadForWrite(
  repo: AdminRepository,
  id: string,
  revision: string | null,
): Promise<Versioned<FormDoc>> {
  const v = await repo.forms.getVersioned(id);
  if (!v) throw new NotFoundError('This form no longer exists.');
  if (revision !== null && v.revision !== revision) {
    throw new ConflictError('Someone else changed this form. Reload to see their changes.');
  }
  return v;
}

/** Writes the doc with the revision check and returns the new revision. */
export async function commit(repo: AdminRepository, id: string, doc: FormDoc, expected: string): Promise<SaveResult> {
  if (!(await repo.forms.save(id, doc, expected))) {
    throw new ConflictError('Someone else changed this form. Reload to see their changes.');
  }
  const fresh = await repo.forms.getVersioned(id);
  return { revision: fresh?.revision ?? expected, updatedAt: doc.updatedAt };
}

/** Slugs used by other forms (drafts are not in the KV map yet). */
async function takenSlugs(repo: AdminRepository, exceptId: string | null): Promise<Set<string>> {
  const all = await repo.forms.listAll();
  return new Set(all.filter((f) => f.id !== exceptId).map((f) => f.doc.slug));
}

/** Creates a form from a template or blank; refuses a template whose gate is not `on`. DB: 3-5. */
export async function createForm(
  repo: AdminRepository,
  deps: EngineDeps,
  input: { title: string; template: string | null; mode?: FormMode | undefined },
  templates: readonly CatalogTemplate[],
  settings: AdminSettings,
  teamEmail: string | null = null,
): Promise<{ id: string; revision: string }> {
  const template = input.template ? templates.find((t) => t.id === input.template) : undefined;
  if (input.template && !template) throw new NotFoundError('This template is not available.');
  if (template) assertTemplateUsable(template);
  const mode = input.mode ?? template?.definition.display.mode ?? settings.general.defaultMode;
  const base: FormDefinition = template ? structuredClone(template.definition) : createEmptyDefinition(mode);
  base.display = { ...base.display, mode };
  const slug = await uniqueSlug(repo.forms, slugify(input.title), await takenSlugs(repo, null));
  const formSettings = defaultSettings(settings, template?.settings ?? null, { to: teamEmail, title: input.title });
  const out = await engineCreateForm(deps, { title: input.title, slug, definition: base, settings: formSettings });
  if (!out.ok) throw new ConflictError('Could not create the form. Try again.');
  const v = await repo.forms.getVersioned(out.id);
  return { id: out.id, revision: v?.revision ?? '' };
}

/** Checks a new slug; when the form is live, claims it and forwards the old link to it. */
async function changeSlug(repo: AdminRepository, id: string, doc: FormDoc, slug: string): Promise<void> {
  if (!SLUG_PATTERN.test(slug)) {
    throw new AdminValidationError('The link is not valid.', [
      { path: 'slug', code: 'SLUG_INVALID', message: 'Use lower-case letters, digits and dashes.' },
    ]);
  }
  const owner = await repo.forms.idForSlug(slug);
  if ((owner && owner !== id) || (await takenSlugs(repo, id)).has(slug)) {
    throw new SlugTakenError('Another form uses this link. Pick a different one.', { path: 'slug' });
  }
  if (doc.publishedRev !== null) {
    if (!(await repo.forms.claimSlug(slug, id))) throw new SlugTakenError('Another form uses this link.');
    await repo.forms.releaseSlug(doc.slug, id);
    await repo.links.move(doc.slug, slug);
  }
}

/** JSON with sorted object keys, so equal settings compare equal whatever the key order. */
function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (value && typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>).filter(([, v]) => v !== undefined);
    return `{${entries
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
      .map(([k, v]) => `${JSON.stringify(k)}:${canonical(v)}`)
      .join(',')}}`;
  }
  return JSON.stringify(value);
}

/** Refuses a change to notification rules or integration uses (they send entry data out). */
export function assertSameRouting(current: FormSettings, next: FormSettings): void {
  if (
    canonical(current.notify) !== canonical(next.notify) ||
    canonical(current.integrations) !== canonical(next.integrations)
  ) {
    throw new ForbiddenRoleError('Only roles that may see entries can change notifications and integrations.', {
      action: 'entries.view',
    });
  }
}

/**
 * Saves the builder draft (autosave); `checkTheme` runs only when the theme changes. `mayRouteEntries` false (the
 * caller may not see entries) keeps notification rules and integration uses as they are. DB: 3 (6-12 with a slug change).
 */
export async function saveDraft(
  repo: AdminRepository,
  input: {
    id: string;
    revision: string;
    title?: string | undefined;
    slug?: string | undefined;
    draft?: FormDefinition | undefined;
    settings?: FormSettings | undefined;
  },
  now: Date,
  checkTheme?: (themeId: string) => Promise<void>,
  mayRouteEntries = true,
  deps?: EngineDeps,
): Promise<SaveResult> {
  const v = await loadForWrite(repo, input.id, input.revision);
  const doc = { ...v.doc };
  const themeId = input.draft?.display.theme.id;
  if (checkTheme && themeId !== undefined && themeId !== doc.draft.display.theme.id) await checkTheme(themeId);
  if (input.slug !== undefined && input.slug !== doc.slug) {
    await changeSlug(repo, input.id, doc, input.slug);
    doc.slug = input.slug;
  }
  if (input.title !== undefined) doc.title = input.title;
  if (input.draft) doc.draft = input.draft;
  if (input.settings && !mayRouteEntries) assertSameRouting(doc.settings, input.settings);
  if (input.settings) doc.settings = input.settings;
  const { errors } = checkForm(doc.draft, doc.settings, 'draft');
  if (errors.length) throw new AdminValidationError(errors[0]?.message ?? 'The draft is not valid.', errors);
  // add-ons check their part before anything is stored (Pro: caps, endings, lapse guard)
  if (deps && input.settings) await assertAddonSettings(deps, input.id, doc.draft, doc.settings);
  doc.updatedAt = now.toISOString();
  return commit(repo, input.id, doc, v.revision);
}

/** Copies a published version back into the draft. DB: 4. */
export async function restoreVersion(
  repo: AdminRepository,
  input: { id: string; revision: string; rev: number },
  now: Date,
): Promise<SaveResult> {
  const v = await loadForWrite(repo, input.id, input.revision);
  const rev = await repo.revisions.get(input.id, input.rev);
  if (!rev) throw new NotFoundError('This version no longer exists.');
  const doc = { ...v.doc, draft: structuredClone(rev.definition), updatedAt: now.toISOString() };
  return commit(repo, input.id, doc, v.revision);
}

/** Copies a form as a new draft. DB: 4-6. */
export async function duplicateForm(repo: AdminRepository, deps: EngineDeps, id: string): Promise<{ id: string }> {
  const src = await repo.forms.get(id);
  if (!src) throw new NotFoundError('This form no longer exists.');
  const title = `${src.title} (copy)`.slice(0, 200);
  const slug = await uniqueSlug(repo.forms, slugify(title), await takenSlugs(repo, null));
  const out = await engineCreateForm(deps, {
    title,
    slug,
    definition: structuredClone(src.draft),
    settings: structuredClone(src.settings),
  });
  if (!out.ok) throw new ConflictError('Could not copy the form. Try again.');
  return { id: out.id };
}

/** Closes or reopens a published form through the engine. DB: 3. */
export async function setStatus(
  repo: AdminRepository,
  deps: EngineDeps,
  input: { id: string; status: Extract<FormStatus, 'published' | 'closed'> },
): Promise<SaveResult> {
  const doc = await repo.forms.get(input.id);
  if (!doc) throw new NotFoundError('This form no longer exists.');
  if (doc.publishedRev === null) {
    throw new AdminValidationError('Publish the form first.', [
      { path: 'status', code: 'NOT_PUBLISHED', message: 'Publish the form before closing it.' },
    ]);
  }
  const out = await setFormStatus(deps, input.id, input.status);
  if (!out.ok) throw new ConflictError('Someone else changed this form. Reload to see their changes.');
  const v = await repo.forms.getVersioned(input.id);
  return { revision: v?.revision ?? '', updatedAt: out.doc.updatedAt };
}
