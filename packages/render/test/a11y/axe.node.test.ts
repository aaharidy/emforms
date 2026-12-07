// @vitest-environment jsdom
/**
 * Accessibility Tests with axe-core (jsdom, Node only)
 *
 * WCAG 2.0-2.2 A/AA rules on the rendered HTML, before and after the runtime starts. Colour contrast needs a real
 * layout, so it is checked by the theme contrast test and the Playwright demo instead.
 */

/**
 * External Dependencies
 */
import axe from 'axe-core';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * Internal Dependencies
 */
import { start } from '../../src/client';
import { FORM_ERROR_KEY, renderForm } from '../../src/ssr';
import { kitchenSink, withMode } from '../fixtures/kitchen-sink.fixture';
import { survey } from '../fixtures/survey.fixture';
import { convReady } from '../support/dom';

/** Runs axe on the document and returns violation summaries. */
async function violations(): Promise<string[]> {
  const result = await axe.run(document, {
    runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] },
    rules: { 'color-contrast': { enabled: false } },
  });
  return result.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`);
}

/** Puts HTML in a page with a language and a main landmark. */
function page(html: string): void {
  document.documentElement.lang = 'en';
  document.title = 'Form test';
  document.body.innerHTML = `<main><h1>Test page</h1>${html}</main>`;
}

describe('axe (WCAG A/AA)', () => {
  // axe's first run sets itself up (about 1.5 s in jsdom); do it in a hook, not inside the first test
  beforeAll(async () => {
    page('<p>Warm-up</p>');
    await violations();
  });
  beforeEach(() =>
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('{}', { status: 200 })),
    ),
  );
  afterEach(() => vi.unstubAllGlobals());

  it('classic form, no JS', async () => {
    page(renderForm(kitchenSink, { token: 't' }).html);
    expect(await violations()).toEqual([]);
  });

  it('classic form, JS started', async () => {
    page(renderForm(kitchenSink, { token: 't' }).html);
    start(document);
    expect(await violations()).toEqual([]);
  });

  it('draft with errors and kept files', async () => {
    page(
      renderForm(kitchenSink, {
        token: 't',
        draft: {
          ref: 'r',
          data: {
            values: { q_email: 'x' },
            errors: {
              q_email: 'INVALID_EMAIL',
              q_role: 'REQUIRED',
              q_nps: 'REQUIRED',
              [FORM_ERROR_KEY]: 'RATE_LIMITED',
            },
            keptFiles: { q_cv: [{ uploadId: 'upl_1', filename: 'cv.pdf' }] },
          },
        },
      }).html,
    );
    expect(await violations()).toEqual([]);
  });

  it('conversational, JS started', async () => {
    page(renderForm(survey, { token: 't', heading: 'Quick survey' }).html);
    start(document);
    await convReady(document.querySelector('form') as HTMLFormElement);
    expect(await violations()).toEqual([]);
  });

  it('conversational kitchen sink, Arabic (rtl)', async () => {
    page(renderForm(withMode(kitchenSink, 'conversational'), { token: 't', lang: 'ar' }).html);
    expect(await violations()).toEqual([]);
  });

  it('ending screen', async () => {
    page(renderForm(kitchenSink, { token: 't', ending: 'default' }).html);
    expect(await violations()).toEqual([]);
  });
});
