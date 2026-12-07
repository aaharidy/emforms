/**
 * renderForRequest + issueFreshToken
 *
 * `render` (in-process from FormEmbed / FormPage): slug or id → published revision → token → optional no-JS draft →
 * `render.form` hooks → HTML. `token`: a fresh signed token for the JS client (no DB).
 */

/**
 * Internal Dependencies
 */
import type { EntryDoc, FormMode, Id, RenderDraft, RenderResult } from '@emforms/schema';
import type { RenderState } from '@emforms/sdk';
import type { EngineDeps } from '@/engine/deps';
import { FormNotFoundError, InvalidRequestError } from '@/engine/errors';
import type { StoredDraft } from '@/engine/submit';
import { isFormId, issueToken, readDoneRef, readDraftRef } from '@/security';

/** Route base of the core plugin. */
export const API_BASE = '/_emdash/api/plugins/emforms';

/** What the page asks for. */
export interface RenderRequest {
  /** Form id or slug. */
  form: string;
  /** Mode override. */
  mode?: FormMode | undefined;
  /** Signed draft ref (`emf_d`), only from `/f/[slug]`. */
  draft?: string | undefined;
  /** `ok` after a no-JS success (shows the ending). */
  status?: string | undefined;
  /** Ending logic picked for that no-JS success (`emf_e`); unknown ids show the first ending. */
  ending?: string | undefined;
  /** Signed `emf_r` ref of that no-JS success: its ending shows the visitor's answers (recall), 10 minutes. */
  recall?: string | undefined;
  /** Page path (for `_back`). */
  back?: string | undefined;
}

/** Render output plus what the page needs to know. */
export interface RenderOutput extends RenderResult {
  /** Form id. */
  formId: string;
  /** The page must not be cached (a draft is shown). */
  noStore: boolean;
  /** Form title (the /f/ page `<title>`). */
  title: string;
  /** Form language (the /f/ page `<html lang>`). */
  lang: string;
}

/** Query parameters of the page path (no-JS fill of query hidden fields). */
function queryOf(back: string): Record<string, string> {
  const at = back.indexOf('?');
  return at < 0 ? {} : Object.fromEntries(new URLSearchParams(back.slice(at + 1).split('#')[0]));
}

/** Reads a valid draft for this form; null when missing, expired or foreign. DB: 1. */
async function readDraft(
  deps: EngineDeps,
  ref: string,
  formId: string,
): Promise<{ draft: RenderDraft; ref: string; back: string } | null> {
  const id = await readDraftRef(deps.keys, ref);
  const doc = id ? ((await deps.repo.shortLived.getDraft(id)) as StoredDraft | null) : null;
  if (!doc || doc.formId !== formId || Date.parse(doc.expiresAt) <= deps.clock.now()) return null;
  const errors: Record<Id, string> = {};
  for (const e of doc.errors) errors[e.fieldId] = e.code;
  return { draft: { values: doc.values, errors, keptFiles: doc.kept ?? {} }, ref, back: doc.back || '/' };
}

/** Answers of an entry as draft text values (what ending recall reads); files are left out. */
function recallValues(entry: EntryDoc): RenderDraft['values'] {
  const out: RenderDraft['values'] = {};
  for (const [k, v] of Object.entries(entry.answers)) {
    if (typeof v === 'string') out[k] = v;
    else if (typeof v === 'number' || typeof v === 'boolean') out[k] = String(v);
    else if (Array.isArray(v)) out[k] = v.filter((x): x is string => typeof x === 'string');
  }
  return out;
}

/** The entry's answers for a no-JS ending, when the ref is valid, fresh and of this form; else null. DB: 0–1. */
async function readRecall(deps: EngineDeps, ref: string, formId: string): Promise<RenderDraft | null> {
  const entryId = await readDoneRef(deps.keys, ref, deps.clock.now());
  const entry = entryId ? await deps.repo.entries.get(entryId) : null;
  if (!entry || entry.formId !== formId) return null;
  return { values: recallValues(entry), errors: {}, keptFiles: {} };
}

/** Renders one form. DB: ≤ 3 (slug, form, revision when not cached) + 1 with a draft or a recall ref. */
export async function renderForRequest(deps: EngineDeps, req: RenderRequest): Promise<RenderOutput> {
  const formId = isFormId(req.form) ? req.form : await deps.repo.forms.idForSlug(req.form);
  const form = formId ? await deps.repo.forms.get(formId) : null;
  const rev = form?.publishedRev ?? null;
  const revision = formId && rev && form?.status !== 'draft' ? await deps.repo.revisions.get(formId, rev) : null;
  if (!formId || !form || !revision) throw new FormNotFoundError('Form not found');
  const state: RenderState = {
    revision,
    settings: form.settings,
    attributes: {},
    needs: [],
    endingOverride: null,
    unavailable: null,
  };
  await deps.hooks.renderForm(state);
  const drafted = req.draft ? await readDraft(deps, req.draft, formId) : null;
  const endings = revision.definition.endings;
  const picked = endings.find((e) => e.id === req.ending) ?? endings[0];
  const endingId = state.endingOverride ?? (req.status === 'ok' && !drafted ? (picked?.id ?? null) : null);
  const ending = endingId ? (endings.find((e) => e.id === endingId) ?? null) : null;
  const recalled = ending && !drafted && req.recall ? await readRecall(deps, req.recall, formId) : null;
  const mode = req.mode ?? revision.definition.display.mode;
  const unavailable = form.status === 'closed' ? 'closed' : (state.unavailable ?? null);
  const siteKey = revision.spam.turnstile ? deps.config.turnstileSiteKey : null;
  const needs = [
    ...new Set([
      ...(mode === 'conversational' ? ['conversational'] : []),
      ...(siteKey ? ['turnstile'] : []),
      ...state.needs,
    ]),
  ];
  const token = await issueToken(deps.keys, formId, revision.rev, deps.clock.now());
  const back = drafted?.back ?? req.back ?? `/f/${form.slug}`;
  const html = deps.renderer.render({
    revision,
    token,
    mode,
    action: `${API_BASE}/submit`,
    back,
    draft: drafted?.draft ?? recalled,
    draftRef: drafted?.ref ?? null,
    ending,
    // an add-on's ending replaces the form only when it takes no answers: draw it as closed (clock or lock)
    closed: ending ? state.endingOverride !== null : unavailable !== null,
    closedReason: unavailable ?? 'closed',
    turnstileSiteKey: siteKey,
    attributes: state.attributes,
    query: queryOf(back),
  });
  const lang = revision.definition.i18n?.default ?? 'en';
  return { html, token, needs, formId, noStore: drafted !== null || recalled !== null, title: form.title, lang };
}

/** Fresh token for the JS client on first interaction (real fill time on cached pages). DB: 0 (key cached). */
export async function issueFreshToken(deps: EngineDeps, formId: string, rev: number): Promise<{ token: string }> {
  if (!isFormId(formId) || !Number.isSafeInteger(rev) || rev < 0) throw new InvalidRequestError('Bad form reference');
  return { token: await issueToken(deps.keys, formId, rev, deps.clock.now()) };
}
