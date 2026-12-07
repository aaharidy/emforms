/**
 * New Form Defaults
 */

/**
 * External Dependencies
 */
import { ulid } from 'ulidx';
import { z } from 'zod';

/**
 * Internal Dependencies
 */
import { CURRENT_SCHEMA_VERSION, DOC_ID_PREFIX, defaultFormSettings } from '@emforms/schema';
import type { FormDefinition, FormDoc, FormSettings, NotifyRule } from '@emforms/schema';
import type { AdminFormsRepo } from '@/routes/admin/shared/repo-types';
import type { AdminSettings } from '@/routes/admin/shared/settings';

/** New form doc id. */
export function newFormId(): string {
  return `${DOC_ID_PREFIX.form}${ulid()}`;
}

/** Turns a title into a slug (ASCII letters, digits, dashes). */
export function slugify(title: string): string {
  const slug = title
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 50);
  return slug || 'form';
}

/** First free slug: `slug`, `slug-2`, ... (checks the KV map and draft forms). */
export async function uniqueSlug(forms: AdminFormsRepo, base: string, taken: ReadonlySet<string>): Promise<string> {
  for (let n = 1; n < 100; n += 1) {
    const candidate = n === 1 ? base : `${base}-${n}`;
    if (!taken.has(candidate) && !(await forms.idForSlug(candidate))) return candidate;
  }
  return `${base}-${Date.now().toString(36)}`;
}

/** Same address check as the save route, so the default rule never blocks an autosave. */
const EMAIL = z.email();

/** The default team notification: every new entry is emailed to `to`, with the answers. */
export function teamNotification(to: string, title: string): NotifyRule {
  return { to: [to], subject: `New entry: ${title}`.slice(0, 200), includeAnswers: true };
}

/**
 * Private settings of a new form: the template's (or the schema defaults) with the site's spam and retention defaults.
 * With a team address and no rule of its own, the form emails each new entry to the team (on by default).
 */
export function defaultSettings(
  site: AdminSettings,
  fromTemplate: FormSettings | null,
  team: { to: string | null; title: string } = { to: null, title: '' },
): FormSettings {
  const base = fromTemplate ? structuredClone(fromTemplate) : defaultFormSettings();
  const to = team.to?.trim().toLowerCase() ?? '';
  const notify = base.notify.length || !EMAIL.safeParse(to).success ? base.notify : [teamNotification(to, team.title)];
  return {
    ...base,
    notify,
    spam: { ...base.spam, honeypot: site.spam.honeypot, minFillMs: site.spam.minFillMs },
    retentionDays: site.files.retentionDays,
  };
}

/** Builds a new draft form doc. */
export function newFormDoc(input: {
  title: string;
  slug: string;
  draft: FormDefinition;
  settings: FormSettings;
  now: Date;
}): FormDoc {
  const at = input.now.toISOString();
  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    slug: input.slug,
    title: input.title,
    status: 'draft',
    publishedRev: null,
    draft: input.draft,
    settings: input.settings,
    createdAt: at,
    updatedAt: at,
    publishedAt: null,
  };
}

/** Counts questions (fields that are not page breaks). */
export function questionCount(def: FormDefinition): number {
  return def.fields.filter((f) => f.type !== 'core/page_break').length;
}
