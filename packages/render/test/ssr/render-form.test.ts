/**
 * renderForm Tests (Node + workerd)
 */

/**
 * External Dependencies
 */
import { CORE_FIELD_TYPES } from '@emforms/schema';
import { describe, expect, it } from 'vitest';

/**
 * Internal Dependencies
 */
import { coreFieldRenderers, renderForm, safeBack } from '../../src/ssr';
import { kitchenSink, withMode } from '../fixtures/kitchen-sink.fixture';
import { survey } from '../fixtures/survey.fixture';

/** All `id="..."` values in the HTML (outside templates and the config). */
function ids(html: string): string[] {
  const body = html.replace(/<template[\s\S]*?<\/template>/g, '').replace(/<script[\s\S]*?<\/script>/g, '');
  return [...body.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1] ?? '');
}

describe('renderForm', () => {
  const html = renderForm(kitchenSink, { token: 'tok_1', back: '/contact' }).html;

  it('has a renderer for every core field type', () => {
    for (const type of CORE_FIELD_TYPES) expect(coreFieldRenderers[type], type).toBeTypeOf('function');
  });

  it('renders a no-JS form that posts multipart to the submit route', () => {
    expect(html).toMatch(/^<form class="emf" id="emf-frm_01kitchen" data-emf /);
    expect(html).toContain('method="post" action="/_emdash/api/plugins/emforms/submit" enctype="multipart/form-data"');
    expect(html).not.toContain('novalidate');
    expect(html).toContain('<input type="hidden" name="_token" value="tok_1">');
    expect(html).toContain('<input type="hidden" name="_back" value="/contact">');
  });

  it('outputs every answerable field with its name', () => {
    for (const f of kitchenSink.definition.fields) {
      if (f.type === 'core/page_break' || f.type === 'core/statement') continue;
      expect(html, f.id).toContain(`name="${f.id}"`);
    }
  });

  it('gives every element a unique id and points every reference at a real id', () => {
    const list = ids(html);
    expect(new Set(list).size).toBe(list.length);
    const refs = [...html.matchAll(/(?:aria-describedby|aria-labelledby|for)="([^"]+)"/g)].flatMap((m) =>
      (m[1] ?? '').split(' '),
    );
    for (const ref of refs) expect(list, ref).toContain(ref);
  });

  it('uses fieldset + legend for groups and a label for single controls', () => {
    expect(html).toMatch(/<fieldset id="emf-frm_01kitchen-q_role"[^>]*><legend class="emf-label"/);
    expect(html).toMatch(
      /<label class="emf-label" id="emf-frm_01kitchen-q_email-label" for="emf-frm_01kitchen-q_email">/,
    );
  });

  it('marks optional fields and keeps logic targets without a static required', () => {
    expect(html).toMatch(/data-field="q_phone"[\s\S]*?<span class="emf-opt" data-emf-opt> \(optional\)/);
    expect(html).toMatch(/name="q_why"(?![^>]*required)[^>]*>/);
    expect(html).toContain('data-field="q_why" data-type="core/long_text" data-emf-step data-hidden');
  });

  it('says "if it applies" on a required question that logic hides (no-JS shows it; CSS hides it with JS)', () => {
    const rev = structuredClone(kitchenSink);
    const why = rev.definition.fields.find((f) => f.id === 'q_why');
    if (why) why.required = true;
    const out = renderForm(rev, { token: null }).html;
    expect(out).toMatch(
      /data-field="q_why"[\s\S]*?data-emf-opt hidden> \(optional\)<\/span><span class="emf-opt emf-opt--nojs"> \(if it applies to you\)/,
    );
    expect(html).not.toContain('emf-opt--nojs');
  });

  it('splits pages at page breaks with a titled group', () => {
    expect(html).toContain('data-emf-page="0"');
    expect(html).toContain(
      '<div class="emf-page" data-emf-page="1" role="group" aria-labelledby="emf-frm_01kitchen-page1"><h2 class="emf-page__title"',
    );
    expect(html).toContain('data-pages="2"');
  });

  it('drops unsafe image URLs and active file types', () => {
    expect(html.replace(/<script[\s\S]*?<\/script>/g, '')).not.toContain('javascript:');
    expect(html).toContain('accept=".pdf,.docx"');
    expect(html).toContain('data-max-bytes="2097152"');
  });

  it('puts theme tokens on the root and a honeypot without focus', () => {
    expect(html).toContain('style="--emf-accent:#1f4fd8;--emf-accent-text:#ffffff;--emf-radius:6px"');
    expect(html).toMatch(/<div class="emf-hp" aria-hidden="true">.*name="_hp" tabindex="-1" autocomplete="off"/);
  });

  it('takes the colour scheme from the theme; a render option still wins; missing is light', () => {
    const themed = (scheme: 'light' | 'dark' | 'auto') => ({
      ...kitchenSink,
      definition: {
        ...kitchenSink.definition,
        display: { ...kitchenSink.definition.display, theme: { ...kitchenSink.definition.display.theme, scheme } },
      },
    });
    expect(renderForm(themed('dark'), { token: null }).html).toContain('data-scheme="dark"');
    expect(renderForm(themed('auto'), { token: null }).html).toContain('data-scheme="auto"');
    expect(renderForm(themed('dark'), { token: null, colorScheme: 'light' }).html).toContain('data-scheme="light"');
    expect(html).toContain('data-scheme="light"');
  });

  it('embeds a slim definition without labels', () => {
    const json = html.match(/<script type="application\/json" data-emf-config>(.*?)<\/script>/)?.[1] ?? '';
    const cfg = JSON.parse(json);
    expect(cfg.form).toBe('frm_01kitchen');
    expect(cfg.def.fields.every((f: { label: string }) => f.label === '')).toBe(true);
    expect(cfg.def.logic).toHaveLength(1);
    expect(cfg.msg.REQUIRED).toBe('Answer this question.');
  });

  it('keeps rule names and switched-off rules out of the visitor config', () => {
    const d = kitchenSink.definition;
    const rule = d.logic[0];
    if (!rule) throw new Error('fixture has a rule');
    const logic = [
      { ...rule, name: 'Internal note' },
      { ...rule, id: 'r_off', enabled: false },
    ];
    const out = renderForm({ ...kitchenSink, definition: { ...d, logic } }, { token: 'tok_1', back: '/contact' }).html;
    const cfg = JSON.parse(out.match(/<script type="application\/json" data-emf-config>(.*?)<\/script>/)?.[1] ?? '{}');
    expect(cfg.def.logic).toHaveLength(1);
    expect(out).not.toContain('Internal note');
  });

  it('renders endings as templates and keeps safe redirects', () => {
    expect(html).toContain('<template data-emf-ending="e_thanks">');
    expect(html).toContain('<template data-emf-ending="e_later" data-redirect="/thanks">');
  });

  it('fills hidden query fields from the render query', () => {
    const out = renderForm(kitchenSink, { token: null, query: { utm_source: 'news"letter' } }).html;
    expect(out).toContain('name="q_src" value="news&#34;letter"');
  });

  it('reports the client chunks it needs', () => {
    expect(renderForm(kitchenSink, { token: null }).needs).toEqual(['uploads']);
    const conv = renderForm(survey, { token: null, needs: ['pro-partials'] }).needs;
    expect(conv).toEqual(['pro-partials', 'conversational']);
    const ts = { ...kitchenSink, spam: { ...kitchenSink.spam, turnstile: true } };
    expect(renderForm(ts, { token: null, turnstileSiteKey: '1x00000000000000000000AA' }).needs).toContain('turnstile');
    expect(renderForm(ts, { token: null }).html).not.toContain('data-emf-turnstile');
  });

  it('renders the closed note for each reason, without the questions', () => {
    const notes = {
      closed: 'This form is closed.',
      full: 'This form is full. It isn’t taking more answers.',
      not_open: 'This form isn’t open yet. Come back later.',
    } as const;
    for (const [reason, note] of Object.entries(notes)) {
      const out = renderForm(kitchenSink, { token: null, closed: true, closedReason: reason as keyof typeof notes });
      const code = { closed: 'FORM_CLOSED', full: 'FORM_FULL', not_open: 'FORM_NOT_OPEN' }[reason];
      // the reason code picks the icon: a clock for "not open yet", a lock otherwise (never the success check)
      expect(out.html).toContain(`<p class="emf-unavailable" role="status" data-reason="${code}">${note}</p>`);
      expect(out.html).not.toContain('data-emf-page');
      expect(out.needs).toEqual([]);
    }
    expect(renderForm(kitchenSink, { token: null, closed: true }).html).toContain('This form is closed.');
  });

  it('applies the mode override and hook attributes', () => {
    const out = renderForm(kitchenSink, {
      token: null,
      mode: 'conversational',
      attributes: { 'pro-chunk': 'x', 'bad name': 'y' },
    }).html;
    expect(out).toContain('data-mode="conversational"');
    expect(out).toContain('data-pro-chunk="x"');
    expect(out).not.toContain('bad name');
  });

  it('renders the same HTML for both modes except the mode attribute', () => {
    const a = renderForm(withMode(kitchenSink, 'classic'), { token: null }).html;
    const b = renderForm(withMode(kitchenSink, 'conversational'), { token: null }).html;
    expect(
      b
        .replace('data-mode="conversational"', 'data-mode="classic"')
        .replace(/"mode":"conversational"/, '"mode":"classic"'),
    ).toBe(a);
  });

  it('runs the schema evaluator on typed draft values at render time', () => {
    const out = renderForm(kitchenSink, {
      token: null,
      draft: { ref: 'd.sig', data: { values: { q_rec: 'no' }, errors: {}, keptFiles: {} } },
    }).html;
    expect(out).toContain('data-field="q_why" data-type="core/long_text" data-emf-step>');
  });

  it('renders the done state with the chosen ending focused', () => {
    const out = renderForm(kitchenSink, { token: null, ending: 'default' }).html;
    expect(out).toMatch(/^<div class="emf emf--done" id="emf-frm_01kitchen"/);
    expect(out).toContain(
      '<div class="emf-ending" data-emf-ending-view tabindex="-1" autofocus><svg class="emf-ending__icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg><h2 class="emf-ending__title">Thanks!</h2>',
    );
    expect(out).toContain('<p>We read every answer.</p><p>You can close this page.</p>');
    expect(renderForm(kitchenSink, { token: null, ending: 'e_later' }).html).toContain('>Saved<');
  });

  it("marks an add-on's ending for a form that takes no answers, so it gets a clock or lock, not the check", () => {
    const soon = renderForm(kitchenSink, { token: null, ending: 'default', closed: true, closedReason: 'not_open' });
    expect(soon.html).toContain('<div class="emf-ending" data-emf-ending-view data-reason="FORM_NOT_OPEN"');
    const full = renderForm(kitchenSink, { token: null, ending: 'default', closed: true, closedReason: 'full' });
    expect(full.html).toContain('data-reason="FORM_FULL"');
    expect(renderForm(kitchenSink, { token: null, ending: 'default' }).html).not.toContain('data-reason');
  });

  it('shows a recall fallback in the no-JS done state (answers are not known there)', () => {
    const withFallback = structuredClone(kitchenSink);
    const first = withFallback.definition.endings[0];
    if (first) first.title = 'Thanks, {{answer:q_name|there}}!';
    expect(renderForm(withFallback, { token: null, ending: 'default' }).html).toContain(
      '<h2 class="emf-ending__title">Thanks, there!</h2>',
    );
  });

  it('takes the engine action and renders the closed note', () => {
    const out = renderForm(kitchenSink, { token: 't', action: '/x/api/plugins/emforms/submit' }).html;
    expect(out).toContain('action="/x/api/plugins/emforms/submit"');
    expect(out).toContain('data-api="/x/api/plugins/emforms"');
    const closed = renderForm(kitchenSink, { token: 't', closed: true }).html;
    expect(closed).toMatch(/^<div class="emf emf--closed" id="emf-frm_01kitchen"/);
    expect(closed).toContain(
      '<p class="emf-unavailable" role="status" data-reason="FORM_CLOSED">This form is closed.</p>',
    );
    expect(closed).not.toContain('<form');
  });

  it('keeps _back relative', () => {
    expect(safeBack('/a?b=1')).toBe('/a?b=1');
    for (const bad of ['//evil.example.test', 'https://evil.example.test', 'javascript:x', '/a b', '/\\x', undefined]) {
      expect(safeBack(bad)).toBe('/');
    }
  });
});
