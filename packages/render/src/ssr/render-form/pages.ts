/**
 * Pages and Field Contexts
 *
 * Groups the flat field list into pages (split at `core/page_break`) and renders each field with its context.
 */

/**
 * Internal Dependencies
 */
import type { ChoiceSettings, Field, FormDefinition, Html, PageBreakSettings, RenderDraft } from '@emforms/schema';
import type { LogicState } from '@emforms/schema/logic';
import type { CoreFieldContext } from '../context';
import { type CoreFieldRenderer, coreFieldRenderers, type FieldRenderer } from '../fields';
import { h } from '../html';
import type { TextSource } from '../i18n';
import { markup } from '../markup';
import { settingsParams } from '../../shared/format';
import { fieldErrorCode } from '../../shared/required';

/** What the page pass needs from `renderForm`. */
export interface PageEnv {
  /** Public definition. */
  definition: FormDefinition;
  /** Messages and translations. */
  text: TextSource;
  /** Instance suffix for ids. */
  instance: string;
  /** Logic state at render time. */
  state: LogicState;
  /** Fields a rule can show or hide. */
  targets: ReadonlySet<string>;
  /** Draft data, if any. */
  draft: RenderDraft | null;
  /** Query parameters for hidden fields. */
  query: Readonly<Record<string, string>>;
  /** Add-on renderers. */
  extra: Readonly<Record<string, FieldRenderer>>;
  /** Heading level of page titles. */
  pageLevel: number;
}

/** Field types that take no answer and get no question number. */
const LAYOUT = new Set(['core/statement', 'core/page_break', 'core/hidden']);

/** Answer text for a recall token (draft values; option labels for choices). */
export function recallText(env: PageEnv, id: string): string {
  const raw = env.draft?.values[id];
  if (raw === undefined) return '';
  const field = env.definition.fields.find((f) => f.id === id);
  const values = Array.isArray(raw) ? raw : [raw];
  if (field?.type !== 'core/choice') return values.join(', ');
  const options = (field.settings as unknown as ChoiceSettings).options ?? [];
  return values
    .map((v) => (v.startsWith('other:') ? v.slice(6) : (options.find((o) => o.id === v)?.label ?? v)))
    .join(', ');
}

/** Builds the render context of one field. */
function fieldContext(env: PageEnv, field: Field, number: number): CoreFieldContext {
  const inputId = `emf-${env.instance}-${field.id}`;
  const recall = (id: string): string => recallText(env, id);
  const newTab = env.text.msg('newTab');
  const description = field.description ? env.text.t(`${field.id}.description`, field.description) : '';
  const errorCode = env.draft?.errors[field.id];
  const draftValue = env.draft?.values[field.id];
  const queryParam = field.type === 'core/hidden' ? (field.settings.param as string | undefined) : undefined;
  const value = draftValue ?? (queryParam ? env.query[queryParam] : undefined);
  const settings = field.settings as Record<string, unknown>;
  const describedBy = [description ? `${inputId}-desc` : '', `${inputId}-err`].filter(Boolean).join(' ');
  return {
    field,
    inputId,
    describedBy,
    ...(value !== undefined ? { value } : {}),
    ...(errorCode ? { error: errorCode } : {}),
    lang: env.text.lang,
    hidden: !env.state.visible.has(field.id),
    t: env.text.t,
    text: env.text,
    label: markup(env.text.t(`${field.id}.label`, field.label), recall, newTab),
    description: description ? markup(description, recall, newTab) : null,
    errorText: errorCode
      ? env.text.err(fieldErrorCode(errorCode, field.type, settings), settingsParams(settings))
      : null,
    requiredAttr: Boolean(field.required) && !env.targets.has(field.id),
    number,
    keptFiles: env.draft?.keptFiles[field.id] ?? [],
    markup: (src: string) => markup(src, recall, newTab),
  };
}

/** Renders one field with the core or add-on renderer (unknown types get a notice). */
function renderOne(env: PageEnv, ctx: CoreFieldContext): Html {
  const core: CoreFieldRenderer | undefined = coreFieldRenderers[ctx.field.type];
  if (core) return core(ctx);
  const addon = env.extra[ctx.field.type];
  if (addon) return addon(ctx);
  return h`<div class="emf-field emf-field--unknown" data-field="${ctx.field.id}" data-type="${ctx.field.type}"><p class="emf-desc">${env.text.msg('unknownField')}</p></div>`;
}

/** Renders every page; returns the HTML and the page count. */
export function renderPages(env: PageEnv): { html: Html; count: number } {
  const pages: Html[] = [];
  let current: Html[] = [];
  let title: string | undefined;
  let number = 0;
  /** Closes the current page. */
  const close = (): void => {
    const i = pages.length;
    const titleId = `emf-${env.instance}-page${i}`;
    const head = title
      ? h`<h${env.pageLevel} class="emf-page__title" id="${titleId}">${title}</h${env.pageLevel}>`
      : '';
    pages.push(
      h`<div class="emf-page" data-emf-page="${i}"${title ? h` role="group" aria-labelledby="${titleId}"` : ''}>${head}<div class="emf-grid">${current}</div></div>`,
    );
    current = [];
  };
  for (const field of env.definition.fields) {
    if (field.type === 'core/page_break') {
      close();
      const t = (field.settings as PageBreakSettings).title;
      title = t ? env.text.t(`${field.id}.settings.title`, t) : undefined;
      continue;
    }
    if (!LAYOUT.has(field.type)) number += 1;
    current.push(renderOne(env, fieldContext(env, field, LAYOUT.has(field.type) ? 0 : number)));
  }
  close();
  return { html: h`${pages}`, count: pages.length };
}
