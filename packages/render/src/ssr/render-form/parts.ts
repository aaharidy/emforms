/**
 * Form Chrome
 *
 * Error summary, progress, buttons, hidden inputs, honeypot, Turnstile slot, endings and the client config.
 */

/**
 * Internal Dependencies
 */
import type { Ending, FormDefinition, Html, Id, RenderDraft } from '@emforms/schema';
import { settingsParams } from '../../shared/format';
import { type ClientConfig, FORM_FIELDS } from '../../shared/protocol';
import { fieldErrorCode, summaryLine } from '../../shared/required';
import { h, raw } from '../html';
import type { TextSource } from '../i18n';
import { isSafeHref, markup, markupResolved, plainInline } from '../markup';

/** Key of form-level errors in `RenderDraft.errors`. */
export const FORM_ERROR_KEY = '_form';

/** Error summary; filled from a draft, or empty and hidden for the client. */
export function renderSummary(
  definition: FormDefinition,
  draft: RenderDraft | null,
  text: TextSource,
  instance: string,
): Html {
  const items: Html[] = [];
  const formCode = draft?.errors[FORM_ERROR_KEY];
  if (formCode) items.push(h`<li>${text.err(formCode)}</li>`);
  for (const f of definition.fields) {
    const code = draft?.errors[f.id];
    if (!code) continue;
    const label = plainInline(text.t(`${f.id}.label`, f.label));
    const message = text.err(fieldErrorCode(code, f.type, f.settings), settingsParams(f.settings));
    items.push(
      h`<li><a href="#emf-${instance}-${f.id}" data-emf-focus="${f.id}">${summaryLine(label, message)}</a></li>`,
    );
  }
  const filled = items.length > 0;
  return h`<div class="emf-summary" data-emf-summary role="alert" tabindex="-1"${filled ? h` autofocus` : h` hidden`}><p class="emf-summary__title">${text.msg('errorSummary')}</p><ul class="emf-summary__list">${items}</ul></div>`;
}

/** Progress bar slot (shown by the client for multi-step and conversational forms). */
export function renderProgress(text: TextSource): Html {
  return h`<div class="emf-progress" data-emf-progress hidden><div class="emf-progress__track" role="progressbar" aria-label="${text.msg('progress')}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><div class="emf-progress__bar"></div></div><p class="emf-progress__text" data-emf-progress-text aria-hidden="true"></p></div>`;
}

/** Back / Next / Submit; Back and Next stay hidden without JS (one long form). */
export function renderNav(definition: FormDefinition, text: TextSource): Html {
  const labels = definition.display.labels;
  const back = text.t('labels.back', labels.back);
  const next = text.t('labels.next', labels.next);
  const submit = text.t('labels.submit', labels.submit);
  return h`<div class="emf-nav"><button type="button" class="emf-btn emf-btn--ghost" data-emf-back hidden>${back}</button><button type="button" class="emf-btn emf-btn--primary" data-emf-next data-label="${next}" hidden>${next}</button><button type="submit" class="emf-btn emf-btn--primary" data-emf-submit>${submit}</button><span class="emf-hint" data-emf-hint aria-hidden="true" hidden>${text.msg('pressEnter')}</span></div>`;
}

/** Hidden inputs, honeypot and the live region. */
export function renderHiddenInputs(
  opts: { token: string | null; back: string; draftRef: string | null; lang: string; honeypot: boolean },
  text: TextSource,
  instance: string,
): Html {
  const hp = opts.honeypot
    ? h`<div class="emf-hp" aria-hidden="true"><label for="emf-${instance}-hp">${text.msg('honeypot')}</label><input id="emf-${instance}-hp" type="text" name="${FORM_FIELDS.honeypot}" tabindex="-1" autocomplete="off" value=""></div>`
    : '';
  const draft = opts.draftRef ? h`<input type="hidden" name="${FORM_FIELDS.draft}" value="${opts.draftRef}">` : '';
  return h`<input type="hidden" name="${FORM_FIELDS.token}" value="${opts.token ?? ''}"><input type="hidden" name="${FORM_FIELDS.back}" value="${opts.back}"><input type="hidden" name="${FORM_FIELDS.lang}" value="${opts.lang}">${draft}${hp}<p class="emf-sr" data-emf-live role="status"></p><p class="emf-notice" data-emf-notice hidden></p>`;
}

/** Turnstile slot; the client renders the widget into it. */
export function renderTurnstile(siteKey: string): Html {
  return h`<div class="emf-turnstile" data-emf-turnstile data-sitekey="${siteKey}"></div>`;
}

/** Check mark above every ending (decorative). */
const ENDING_ICON = raw(
  '<svg class="emf-ending__icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
);

/** Ending body: blank lines make paragraphs. */
function renderEndingBody(src: string, recall: (id: string) => string, newTab: string, final: boolean): Html {
  const paras = src.split(/\n\s*\n/).filter((p) => p.trim());
  const render = final ? markupResolved : markup;
  return h`${paras.map((p) => h`<p>${render(p.trim(), recall, newTab)}</p>`)}`;
}

/** One ending screen; `reason` (a `FORM_*` code) marks a form that takes no answers, drawn with a clock or lock. */
export function renderEndingView(
  ending: Ending,
  text: TextSource,
  level: number,
  recall: (id: string) => string,
  autofocus = false,
  reason: string | null = null,
): Html {
  // The focused done view (no-JS success) has its final answers: resolve recall so empty tokens collapse.
  const render = autofocus ? markupResolved : markup;
  const title = render(text.t(`endings.${ending.id}.title`, ending.title), recall, text.msg('newTab'));
  const body = renderEndingBody(
    text.t(`endings.${ending.id}.body`, ending.body),
    recall,
    text.msg('newTab'),
    autofocus,
  );
  const state = reason ? h` data-reason="${reason}"` : '';
  return h`<div class="emf-ending" data-emf-ending-view${state} tabindex="-1"${autofocus ? h` autofocus` : ''}>${ENDING_ICON}<h${level} class="emf-ending__title">${title}</h${level}><div class="emf-ending__body">${body}</div></div>`;
}

/** Templates of every ending (the client shows the one the server picks). */
export function renderEndingTemplates(definition: FormDefinition, text: TextSource, level: number): Html {
  return h`${definition.endings.map((e) => {
    const redirect = e.redirectUrl && isSafeHref(e.redirectUrl) ? h` data-redirect="${e.redirectUrl}"` : '';
    return h`<template data-emf-ending="${e.id}"${redirect}>${renderEndingView(e, text, level, () => '')}</template>`;
  })}`;
}

/** Picks an ending by id; `default` or unknown → the first one. */
export function pickEnding(definition: FormDefinition, id: Id | 'default'): Ending | null {
  return definition.endings.find((e) => e.id === id) ?? definition.endings[0] ?? null;
}

/** JSON safe inside `<script>` (no `<`, `>`, `&`, line separators). */
export function safeJson(value: unknown): string {
  return JSON.stringify(value).replace(
    /[<>&\u2028\u2029]/g,
    (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`,
  );
}

/** Slim public definition for the client evaluator and validators (labels, rule names, i18n and add-on data stripped). */
export function slimDefinition(definition: FormDefinition): FormDefinition {
  return {
    fields: definition.fields.map((f) => ({
      id: f.id,
      type: f.type,
      typeVersion: f.typeVersion,
      label: '',
      settings: f.settings,
      ...(f.required ? { required: true } : {}),
      ...(f.hiddenByDefault ? { hiddenByDefault: true } : {}),
    })),
    // Rule names are builder-only and switched-off rules never run: visitors get neither.
    logic: definition.logic.filter((r) => r.enabled !== false).map(({ name: _name, enabled: _on, ...r }) => r),
    endings: definition.endings.map((e) => ({ id: e.id, title: '', body: '' })),
    display: definition.display,
  };
}

/** The config script the client reads. */
export function renderConfig(config: ClientConfig): Html {
  return raw(`<script type="application/json" data-emf-config>${safeJson(config)}</script>`);
}
