/**
 * Standalone Page Heading Tests
 */

/**
 * External Dependencies
 */
import { describe, expect, it } from 'vitest';

/**
 * Internal Dependencies
 */
import { renderForm, withPageHeading } from '../../src/ssr';
import { kitchenSink } from '../fixtures/kitchen-sink.fixture';

describe('withPageHeading', () => {
  it('puts an h1 first inside the form and names the form by it', () => {
    const { html } = renderForm(kitchenSink, { token: 't' });
    const out = withPageHeading(html, 'Join the beta');
    const id = `emf-${kitchenSink.formId}-title`;
    expect(out).toMatch(
      new RegExp(
        `^<form class="emf"[^>]* aria-labelledby="${id}"><h1 class="emf-heading emf-heading--page" id="${id}">Join the beta</h1>`,
      ),
    );
    expect(out.match(/<h1/g)).toHaveLength(1);
  });

  it('escapes the title', () => {
    const { html } = renderForm(kitchenSink, { token: 't' });
    const out = withPageHeading(html, '<script>alert(1)</script> " onmouseover=');
    expect(out).not.toContain('<script>alert');
    expect(out).toContain('&#60;script&#62;');
  });

  it('keeps an existing label and heads the ending and closed views too', () => {
    const named = renderForm(kitchenSink, { token: 't', heading: 'Inline' }).html;
    const root = /^<form[^>]*>/.exec(withPageHeading(named, 'Page'))?.[0] ?? '';
    expect(root.match(/aria-labelledby=/g)).toHaveLength(1);
    const done = renderForm(kitchenSink, { token: 't', ending: 'default' }).html;
    expect(withPageHeading(done, 'Page')).toMatch(/^<div class="emf emf--done"[^>]*><h1 /);
    const closed = renderForm(kitchenSink, { token: 't', closed: true }).html;
    expect(withPageHeading(closed, 'Page')).toMatch(/^<div class="emf emf--closed"[^>]*><h1 /);
  });

  it('leaves unknown HTML and empty titles alone', () => {
    expect(withPageHeading('<p>x</p>', 'Title')).toBe('<p>x</p>');
    const { html } = renderForm(kitchenSink, { token: 't' });
    expect(withPageHeading(html, '  ')).toBe(html);
  });
});
