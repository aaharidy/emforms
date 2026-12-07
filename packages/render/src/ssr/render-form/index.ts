/**
 * renderForm
 *
 * A published revision to one HTML string. The same HTML serves classic, conversational and the builder preview,
 * and works with JS off (one long form, native validation, POST + 303).
 */

/**
 * Internal Dependencies
 */
import type { Answers, FormDefinition, FormRevision, Html, RenderDraft, RenderResult } from '@emforms/schema';
import { validateAnswer } from '@emforms/schema/client';
import { evaluateForm } from '@emforms/schema/logic';
import { logicTargets, withMode } from '../../shared/logic';
import { type ClientConfig, DEFAULT_API_BASE } from '../../shared/protocol';
import { h } from '../html';
import { directionOf, errorTexts, type TextSource, textSource } from '../i18n';
import { CLIENT_MESSAGE_KEYS } from '../messages';
import { tokenStyle } from '../theme';
import { type PageEnv, recallText, renderPages } from './pages';
import {
  pickEnding,
  renderConfig,
  renderEndingTemplates,
  renderEndingView,
  renderHiddenInputs,
  renderNav,
  renderProgress,
  renderSummary,
  renderTurnstile,
  slimDefinition,
} from './parts';
import type { RenderFormOptions } from './types';

export type { RenderFormOptions } from './types';
export { FORM_ERROR_KEY, safeJson, slimDefinition } from './parts';

/** Keeps `_back` relative and on this site; anything else becomes `/`. */
export function safeBack(back: string | undefined): string {
  return back && /^\/(?!\/)/.test(back) && !/[\s\\]/.test(back) ? back : '/';
}

/** Draft values (no-JS strings) as typed answers, so logic reads them like the server does. */
function typedAnswers(definition: FormDefinition, draft: RenderDraft | null): Answers {
  const out: Answers = {};
  for (const field of definition.fields) {
    const raw = draft?.values[field.id];
    if (raw === undefined) continue;
    const result = validateAnswer(field, raw);
    if (result.ok && result.value !== null) out[field.id] = result.value;
  }
  return out;
}

/** Safe id fragment for the instance suffix. */
function instanceOf(opts: RenderFormOptions, formId: string): string {
  return (opts.instance ?? formId).replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 40) || 'form';
}

/** Route base: `apiBase`, else `action` without `/submit`, else the default. */
function apiOf(opts: RenderFormOptions): string {
  return opts.apiBase ?? opts.action?.replace(/\/submit$/, '') ?? DEFAULT_API_BASE;
}

/** Message of the closed note per reason. */
const CLOSED_NOTE = { closed: 'FORM_CLOSED', full: 'FORM_FULL', not_open: 'FORM_NOT_OPEN' } as const;

/** Root attributes shared by the form, the done state and the closed note. */
function rootAttrs(revision: FormRevision, opts: RenderFormOptions, instance: string, text: TextSource): Html {
  const d = revision.definition.display;
  const mode = opts.mode ?? d.mode;
  const style = tokenStyle(d.theme.tokens);
  const extra = Object.entries(opts.attributes ?? {})
    .filter(([k]) => /^[a-z][a-z0-9-]{0,40}$/.test(k))
    .map(([k, v]) => h` data-${k}="${v}"`);
  return h`id="emf-${instance}" data-emf data-form="${revision.formId}" data-rev="${revision.rev}" data-mode="${mode}" data-layout="${d.layout}" data-progress="${d.progress}" data-theme="${d.theme.id}" data-scheme="${opts.colorScheme ?? d.theme.scheme ?? 'light'}" data-api="${apiOf(opts)}" lang="${text.lang}" dir="${opts.dir ?? directionOf(text.lang)}"${style ? h` style="${style}"` : ''}${extra}`;
}

/** Client chunk ids this render needs. */
function needsOf(revision: FormRevision, opts: RenderFormOptions, mode: string): string[] {
  const out = new Set<string>(opts.needs ?? []);
  if (mode === 'conversational') out.add('conversational');
  if (revision.spam.turnstile && opts.turnstileSiteKey) out.add('turnstile');
  if (revision.definition.fields.some((f) => f.type === 'core/file')) out.add('uploads');
  return [...out];
}

/** Renders one published revision. Pure: same input, same HTML. */
export function renderForm(revision: FormRevision, opts: RenderFormOptions): RenderResult {
  const definition = revision.definition;
  const lang = opts.lang ?? definition.i18n?.default ?? 'en';
  const text = textSource(definition, lang, opts.messages);
  const instance = instanceOf(opts, revision.formId);
  const mode = opts.mode ?? definition.display.mode;
  const level = opts.headingLevel ?? 2;
  const heading = opts.heading
    ? h`<h${level} class="emf-heading" id="emf-${instance}-h">${opts.heading}</h${level}>`
    : '';
  const draft = opts.draft?.data ?? null;
  const shown = withMode(definition, mode);
  const state = evaluateForm({ definition: shown, answers: typedAnswers(definition, draft) });
  const env: PageEnv = {
    definition,
    text,
    instance,
    state,
    targets: logicTargets(definition),
    draft,
    query: opts.query ?? {},
    extra: opts.fieldRenderers ?? {},
    pageLevel: opts.heading ? Math.min(level + 1, 6) : level,
  };
  const needs = needsOf(revision, opts, mode);

  const reason = opts.closed ? CLOSED_NOTE[opts.closedReason ?? 'closed'] : null;
  if (opts.ending) {
    const ending = pickEnding(definition, opts.ending === 'default' ? (state.ending ?? 'default') : opts.ending);
    const recall = (id: string): string => recallText(env, id);
    const view = ending ? renderEndingView(ending, text, level, recall, true, reason) : '';
    const html = h`<div class="emf emf--done" ${rootAttrs(revision, opts, instance, text)}>${heading}${view}</div>`;
    return { html: html.__html, token: opts.token, needs: [] };
  }

  if (reason) {
    const note = h`<p class="emf-unavailable" role="status" data-reason="${reason}">${text.err(reason)}</p>`;
    const html = h`<div class="emf emf--closed" ${rootAttrs(revision, opts, instance, text)}>${heading}${note}</div>`;
    return { html: html.__html, token: opts.token, needs: [] };
  }

  const config: ClientConfig = {
    v: 1,
    form: revision.formId,
    rev: revision.rev,
    api: apiOf(opts),
    def: slimDefinition(shown),
    msg: { ...Object.fromEntries(CLIENT_MESSAGE_KEYS.map((k) => [k, text.msg(k)])), ...errorTexts(text) },
  };
  const pages = renderPages(env);
  const back = safeBack(opts.back);
  const backLink = opts.draft ? h`<p class="emf-backlink"><a href="${back}">${text.msg('back')}</a></p>` : '';
  const named = opts.heading ? h` aria-labelledby="emf-${instance}-h"` : '';
  const html = h`<form class="emf" ${rootAttrs(revision, opts, instance, text)} data-pages="${pages.count}" method="post" action="${opts.action ?? `${config.api}/submit`}" enctype="multipart/form-data" accept-charset="utf-8"${named}>${heading}${backLink}${renderSummary(definition, draft, text, instance)}${renderProgress(text)}${pages.html}${revision.spam.turnstile && opts.turnstileSiteKey ? renderTurnstile(opts.turnstileSiteKey) : ''}${renderHiddenInputs({ token: opts.token, back, draftRef: opts.draft?.ref ?? null, lang, honeypot: revision.spam.honeypot }, text, instance)}${renderNav(definition, text)}${renderEndingTemplates(definition, text, level)}${renderConfig(config)}</form>`;
  return { html: html.__html, token: opts.token, needs };
}
