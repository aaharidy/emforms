/**
 * Demo Pages
 *
 * Static pages built from the golden fixtures with the real renderer (no EmDash). Bundled by `server.mjs`.
 */

/**
 * Internal Dependencies
 */
import type { FormRevision } from '@emforms/schema';
import { type RenderFormOptions, renderForm, withPageHeading } from '../src/ssr';
import { cardsForm } from '../test/fixtures/cards.fixture';
import { kitchenSink, withMode } from '../test/fixtures/kitchen-sink.fixture';
import { survey } from '../test/fixtures/survey.fixture';

/** One demo page. */
interface Demo {
  /** Page heading. */
  title: string;
  /** Revision to render. */
  rev: FormRevision;
  /** Extra render options. */
  opts?: Partial<RenderFormOptions>;
  /** Page language. */
  lang?: string;
  /** Dark page. */
  dark?: boolean;
  /** Standalone `/f/` page layout (FormPage): page heading, card or stage, page CSS. */
  page?: boolean;
}

/** Theme variant of a revision. */
function themed(rev: FormRevision, id: string): FormRevision {
  const display = { ...rev.definition.display, theme: { id } };
  return { ...rev, definition: { ...rev.definition, display } };
}

/** Every demo by path. */
export const DEMOS: Record<string, Demo> = {
  '/classic': { title: 'Classic, two pages', rev: kitchenSink, opts: { heading: 'Join the beta' } },
  '/conversational': { title: 'Conversational survey', rev: survey },
  '/conv-sink': { title: 'Conversational, every field', rev: withMode(kitchenSink, 'conversational') },
  '/rtl': { title: 'Arabic (right to left)', rev: kitchenSink, opts: { lang: 'ar' }, lang: 'ar' },
  '/dark': { title: 'Dark scheme', rev: survey, opts: { colorScheme: 'dark' }, dark: true },
  '/dark-accent': { title: 'Dark, custom accent', rev: kitchenSink, opts: { colorScheme: 'dark' }, dark: true },
  '/paper-dark': {
    title: 'Paper, dark',
    rev: themed(kitchenSink, 'core/paper'),
    opts: { colorScheme: 'dark' },
    dark: true,
  },
  '/contrast-dark': {
    title: 'Contrast, dark',
    rev: themed(kitchenSink, 'core/contrast'),
    opts: { colorScheme: 'dark' },
    dark: true,
  },
  '/paper-auto': {
    title: 'Paper, follows the OS',
    rev: themed(kitchenSink, 'core/paper'),
    opts: { colorScheme: 'auto' },
  },
  '/paper': { title: 'Paper theme', rev: themed(kitchenSink, 'core/paper') },
  '/contrast': { title: 'Contrast theme', rev: themed(kitchenSink, 'core/contrast') },
  '/page-classic': { title: 'Join the beta', rev: kitchenSink, page: true },
  '/page-conv': { title: 'Product feedback', rev: survey, page: true },
  '/page-conv-sink': { title: 'Every field', rev: withMode(kitchenSink, 'conversational'), page: true },
  '/page-dark': { title: 'Product feedback', rev: survey, opts: { colorScheme: 'dark' }, page: true },
  '/page-rtl': { title: 'انضم إلى النسخة التجريبية', rev: kitchenSink, opts: { lang: 'ar' }, lang: 'ar', page: true },
  '/draft': {
    title: 'No-JS reject, pre-filled',
    rev: kitchenSink,
    opts: {
      draft: {
        ref: 'drf_demo.sig',
        data: {
          values: { q_name: 'Sam Rivera', q_email: 'sam@example', q_role: 'dev' },
          errors: { q_email: 'INVALID_EMAIL', q_nps: 'REQUIRED' },
          keptFiles: { q_cv: [{ uploadId: 'upl_kept', filename: 'cv.pdf' }] },
        },
      },
    },
  },
};

/** Escapes text for the demo shell. */
function esc(s: string): string {
  return s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
}

/** Full HTML page for a path, or null. `?nojs=1` leaves the script out; `?emf=ok` shows the ending. */
export function renderPage(url: URL): string | null {
  if (url.pathname === '/') {
    const links = Object.entries(DEMOS).map(
      ([p, d]) => `<li><a href="${p}">${esc(d.title)}</a> · <a href="${p}?nojs=1">no JS</a></li>`,
    );
    return shell('emforms demo', 'en', false, `<ul>${links.join('')}</ul>`, true);
  }
  if (url.pathname === '/matrix') return matrixPage(url);
  const demo = DEMOS[url.pathname];
  if (!demo) return null;
  const query = Object.fromEntries(url.searchParams);
  const done = url.searchParams.get('emf') === 'ok';
  const { html } = renderForm(demo.rev, {
    token: 'tok_ssr',
    back: url.pathname,
    query,
    ...(done ? { ending: 'default' } : {}),
    ...demo.opts,
  });
  const js = url.searchParams.get('nojs') !== '1';
  if (demo.page) return pageShell(demo.title, demo.lang ?? 'en', withPageHeading(html, demo.title), js);
  return shell(demo.title, demo.lang ?? 'en', Boolean(demo.dark), html, js);
}

/** Forms the matrix can show. */
const MATRIX_FORMS: Record<string, FormRevision> = { sink: kitchenSink, cards: cardsForm, survey };

/**
 * `/matrix?theme=core/paper&scheme=dark&host=dark`: one theme × scheme on a light or dark host page. Also `form=`
 * (sink, cards, survey), `mode=conversational`, `page=1` (the /f/ page), `reason=not_open` (closed note) and
 * `done=1` (with `reason`: an add-on's ending for a form that takes no answers).
 */
function matrixPage(url: URL): string {
  const q = url.searchParams;
  const theme = q.get('theme') ?? 'core/base';
  const scheme = (q.get('scheme') ?? 'light') as 'light' | 'dark' | 'auto';
  const host = q.get('host') === 'dark';
  const base = MATRIX_FORMS[q.get('form') ?? 'sink'] ?? kitchenSink;
  const rev = themed(q.get('mode') === 'conversational' ? withMode(base, 'conversational') : base, theme);
  const display = { ...rev.definition.display, theme: { ...rev.definition.display.theme, scheme } };
  const reason = q.get('reason') as 'closed' | 'full' | 'not_open' | null;
  const { html } = renderForm(
    { ...rev, definition: { ...rev.definition, display } },
    {
      token: 'tok_ssr',
      back: '/matrix',
      ...(reason ? { closed: true, closedReason: reason } : {}),
      ...(q.get('done') === '1' ? { ending: 'default' } : {}),
    },
  );
  const title = `${theme} ${scheme} on a ${host ? 'dark' : 'light'} page`;
  if (q.get('page') === '1') return pageShell(title, 'en', withPageHeading(html, 'Customer survey'), true);
  return shell(title, 'en', host, html, true);
}

/** The /f/ page shell, as FormRoute + FormPage output it. */
function pageShell(title: string, lang: string, body: string, js: boolean): string {
  const dir = lang === 'ar' ? 'rtl' : 'ltr';
  const css = ['base', 'paper', 'contrast', 'page']
    .map((t) => `<link rel="stylesheet" href="/themes/${t}.css">`)
    .join('');
  const script = js ? '<script type="module" src="/client/demo.js"></script>' : '';
  return `<!doctype html><html lang="${lang}" dir="${dir}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(title)}</title>${css}</head><body class="emf-route-body"><main><div class="emf-route" data-emf-standalone>${body}</div></main>${script}</body></html>`;
}

/** Page shell with the theme CSS and the client script. */
function shell(title: string, lang: string, dark: boolean, body: string, js: boolean): string {
  const dir = lang === 'ar' ? 'rtl' : 'ltr';
  const css = ['base', 'paper', 'contrast'].map((t) => `<link rel="stylesheet" href="/themes/${t}.css">`).join('');
  const script = js ? '<script type="module" src="/client/demo.js"></script>' : '';
  return `<!doctype html><html lang="${lang}" dir="${dir}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(title)}</title>${css}<style>body{margin:0;font-family:system-ui,sans-serif;background:${dark ? '#18181b;color:#f4f4f5' : '#ffffff;color:#18181b'}}main{max-width:44rem;margin:0 auto;padding:2rem 1rem}a{color:inherit}</style></head><body><main><h1>${esc(title)}</h1>${body}</main>${script}</body></html>`;
}
