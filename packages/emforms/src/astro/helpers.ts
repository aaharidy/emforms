/**
 * Astro Helpers (`emforms/astro-helpers`)
 *
 * Used by the shipped `.astro` files, which cannot use the `@/` alias.
 */

/**
 * EmDash / Astro Dependencies
 */
import type { PublicPluginApiRouteHandler } from 'emdash/plugin-utils';

/**
 * Internal Dependencies
 */
import { directionOf, withPageHeading } from '@emforms/render/ssr';
import type { RenderResult } from '@emforms/schema';
import { type AddonRenderChunk, listRenderChunks } from '@emforms/sdk';

/** What `FormEmbed` asks the render route for. */
export interface RenderRequest {
  /** Form id or slug. */
  form: string;
  /** Optional mode override. */
  mode?: 'classic' | 'conversational' | undefined;
  /** Signed draft ref (`emf_d`), only from `FormPage`. */
  draft?: string | undefined;
  /** Current page URL (origin for the in-process request, `emf` status, `_back`). */
  url: URL;
}

/** Outcome for the component: HTML, or a safe message. */
export type RenderOutcome =
  | { ok: true; html: string; needs: string[]; noStore: boolean; title?: string; lang?: string }
  | { ok: false; message: string };

/** What the /f/ page puts in its `<head>` and on `<html>`. */
export interface PageHead {
  /** Document title. */
  title: string;
  /** Page language. */
  lang: string;
  /** Text direction. */
  dir: 'ltr' | 'rtl';
}

/** Query params our redirects add; removed from `_back`. */
const OUR_PARAMS = ['emf', 'emf_d', 'emf_e', 'emf_r'];

/** Relative page path for `_back` (our params removed). */
export function backPath(url: URL): string {
  const params = new URLSearchParams(url.search);
  for (const p of OUR_PARAMS) params.delete(p);
  const q = params.toString();
  return `${url.pathname}${q ? `?${q}` : ''}`;
}

/** Calls the public `render` route in-process and unwraps the result. */
export async function readRenderResult(
  handler: PublicPluginApiRouteHandler | undefined,
  input: RenderRequest,
): Promise<RenderOutcome> {
  if (!handler) return { ok: false, message: 'Forms are not available on this page.' };
  const target = new URL('/_emdash/api/plugins/emforms/render', input.url);
  target.searchParams.set('form', input.form);
  if (input.mode) target.searchParams.set('mode', input.mode);
  if (input.draft) target.searchParams.set('draft', input.draft);
  if (input.url.searchParams.get('emf') === 'ok') {
    target.searchParams.set('status', 'ok');
    const ending = input.url.searchParams.get('emf_e');
    if (ending) target.searchParams.set('ending', ending);
    const recall = input.url.searchParams.get('emf_r');
    if (recall) target.searchParams.set('recall', recall);
  }
  target.searchParams.set('back', backPath(input.url));
  const res = await handler('emforms', 'GET', 'render', new Request(target, { method: 'GET' }));
  const data = res.data as (Partial<RenderResult> & { noStore?: boolean; title?: string; lang?: string }) | undefined;
  if (!res.success || typeof data?.html !== 'string') {
    return { ok: false, message: 'This form is not available right now.' };
  }
  const head = {
    ...(typeof data.title === 'string' ? { title: data.title } : {}),
    ...(typeof data.lang === 'string' ? { lang: data.lang } : {}),
  };
  return { ok: true, html: data.html, needs: data.needs ?? [], noStore: data.noStore === true, ...head };
}

/** Add-on render chunks (registered by components entries) that the render result asks for, in `needs` order. */
export function renderChunksFor(outcome: RenderOutcome): AddonRenderChunk[] {
  if (!outcome.ok) return [];
  const byId = new Map(listRenderChunks().map((c) => [c.id, c]));
  return [...new Set(outcome.needs)].flatMap((id) => byId.get(id) ?? []);
}

/** The /f/ page's outcome: the form named by an `<h1>` with its title (inside the form, so it takes the theme). */
export function pageOutcome(outcome: RenderOutcome): RenderOutcome {
  if (!outcome.ok || !outcome.title) return outcome;
  return { ...outcome, html: withPageHeading(outcome.html, outcome.title) };
}

/** Title, language and direction of the /f/ page: "Form · Site", "Error: …" on a returned draft (WCAG 2.4.2, 3.1.1). */
export function pageHead(outcome: RenderOutcome, siteTitle: string | undefined): PageHead {
  const site = siteTitle?.trim() ? ` · ${siteTitle.trim()}` : '';
  if (!outcome.ok) return { title: `${outcome.message}${site}`, lang: 'en', dir: 'ltr' };
  const lang = outcome.lang ?? 'en';
  const name = `${outcome.title || 'Form'}${site}`;
  return { title: outcome.noStore ? `Error: ${name}` : name, lang, dir: directionOf(lang) };
}
