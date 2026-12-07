/**
 * No-JS Draft Rendering Tests (Node + workerd)
 *
 * A rejected no-JS submit comes back pre-filled, with a focused summary and per-field errors (ARCHITECTURE §6.6).
 */

/**
 * External Dependencies
 */
import { describe, expect, it } from 'vitest';

/**
 * Internal Dependencies
 */
import { FORM_ERROR_KEY, renderForm } from '../../src/ssr';
import { kitchenSink } from '../fixtures/kitchen-sink.fixture';

const draftHtml = renderForm(kitchenSink, {
  token: 'tok',
  back: '/contact',
  draft: {
    ref: 'drf_1.sig',
    data: {
      values: {
        q_name: 'Sam Rivera',
        q_email: 'sam@example',
        q_tools: ['astro', 'emdash'],
        q_role: 'other:Writer',
        q_rec: 'no',
        q_why: 'Docs',
      },
      errors: { q_email: 'INVALID_EMAIL', q_nps: 'REQUIRED', q_why: 'TOO_LONG', [FORM_ERROR_KEY]: 'TOKEN_EXPIRED' },
      keptFiles: { q_cv: [{ uploadId: 'upl_01', filename: 'cv.pdf' }] },
    },
  },
}).html;

describe('draft render', () => {
  it('pre-fills text, choices and the "Other" text', () => {
    expect(draftHtml).toContain(
      'name="q_name" aria-describedby="emf-frm_01kitchen-q_name-err" required value="Sam Rivera"',
    );
    expect(draftHtml).toMatch(/value="astro" checked/);
    expect(draftHtml).toMatch(/value="emdash" checked/);
    expect(draftHtml).toMatch(/value="_other" checked/);
    expect(draftHtml).toContain('name="_other.q_role" value="Writer"');
    expect(draftHtml).toMatch(/value="no" checked/);
    expect(draftHtml).toContain('>Docs</textarea>');
  });

  it('shows a focused summary with form and field errors in field order', () => {
    const summary = draftHtml.match(/<div class="emf-summary"[^>]*>[\s\S]*?<\/div>/)?.[0] ?? '';
    expect(summary).toContain('role="alert" tabindex="-1" autofocus');
    expect(summary).not.toContain('hidden');
    expect(summary.indexOf('This page was open too long')).toBeLessThan(summary.indexOf('Work email'));
    expect(summary.indexOf('Work email')).toBeLessThan(summary.indexOf('How likely'));
    expect(summary).toContain(
      '<a href="#emf-frm_01kitchen-q_email" data-emf-focus="q_email">Work email: Enter an email address like name@example.com.</a>',
    );
  });

  it('puts the error under the field and marks the control invalid', () => {
    expect(draftHtml).toContain('class="emf-field emf-field--half emf-field--error" data-field="q_email"');
    expect(draftHtml).toMatch(/name="q_email"[^>]*aria-invalid="true"/);
    expect(draftHtml).toContain(
      'id="emf-frm_01kitchen-q_email-err" data-emf-error>Enter an email address like name@example.com.</p>',
    );
    expect(draftHtml).toContain('id="emf-frm_01kitchen-q_why-err" data-emf-error>Use 500 characters or fewer.</p>');
    expect(draftHtml).toMatch(/name="q_nps" value="0" required aria-invalid="true"/);
  });

  it('keeps files as text with a hidden upload id and drops the static required', () => {
    expect(draftHtml).toContain(
      '<li class="emf-file__item">File kept: cv.pdf<input type="hidden" name="_kept.q_cv" value="upl_01"></li>',
    );
    expect(draftHtml).toMatch(/<input class="emf-file" type="file"(?![^>]*required)/);
  });

  it('sends the draft ref back and links to the page the visitor came from', () => {
    expect(draftHtml).toContain('<input type="hidden" name="_draft" value="drf_1.sig">');
    expect(draftHtml).toContain('<p class="emf-backlink"><a href="/contact">Back to the page you came from</a></p>');
  });

  it('fills recall tokens from draft values (option labels for choices)', () => {
    expect(draftHtml).toContain('Thanks, <span class="emf-recall" data-emf-recall="q_name">Sam Rivera</span>');
  });

  it('falls back to INVALID text for unknown codes', () => {
    const html = renderForm(kitchenSink, {
      token: null,
      draft: { ref: 'r', data: { values: {}, errors: { q_name: 'SOMETHING_NEW' }, keptFiles: {} } },
    }).html;
    expect(html).toContain('data-emf-error>Check this answer.</p>');
  });
});
