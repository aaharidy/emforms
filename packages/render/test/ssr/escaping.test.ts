/**
 * Escaping Tests (Node + workerd)
 *
 * Hostile text in every label, description, option, setting, ending and heading must come out inert.
 */

/**
 * External Dependencies
 */
import { describe, expect, it } from 'vitest';

/**
 * Internal Dependencies
 */
import type { Field, FormRevision } from '@emforms/schema';
import { renderForm } from '../../src/ssr';
import { kitchenSink } from '../fixtures/kitchen-sink.fixture';

const EVIL = [
  '<script>alert(1)</script>',
  '" onmouseover="alert(1)',
  "' onfocus='alert(1)",
  '{{answer:q_name}}{{answer:q_name}}',
  '</script><script>x</script>',
];

/** Replaces every string in settings with the hostile text. */
function poison(value: unknown, text: string): unknown {
  if (typeof value === 'string') return text;
  if (Array.isArray(value)) return value.map((v) => poison(v, text));
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, k === 'id' ? v : poison(v, text)]));
  }
  return value;
}

/** Fixture with hostile text everywhere visitors can see. */
function hostile(text: string): FormRevision {
  const def = kitchenSink.definition;
  const fields = def.fields.map(
    (f): Field => ({
      ...f,
      label: text,
      description: text,
      settings: poison(f.settings, text) as Record<string, unknown>,
    }),
  );
  return {
    ...kitchenSink,
    definition: {
      ...def,
      fields,
      endings: def.endings.map((e) => ({ ...e, title: text, body: text, redirectUrl: text })),
      display: {
        ...def.display,
        labels: { submit: text, next: text, back: text },
        theme: { id: text, tokens: { accent: text } },
      },
    },
  };
}

/** Body without the JSON config (checked on its own). */
function body(html: string): string {
  return html.replace(/<script type="application\/json" data-emf-config>[\s\S]*?<\/script>/, '');
}

describe('escaping', () => {
  for (const text of EVIL) {
    it(`keeps ${JSON.stringify(text.slice(0, 24))} inert`, () => {
      const html = renderForm(hostile(text), {
        token: text,
        back: text,
        heading: text,
        draft: {
          ref: text,
          data: {
            values: { q_name: text, q_role: text },
            errors: { q_name: 'REQUIRED' },
            keptFiles: { q_cv: [{ uploadId: text, filename: text }] },
          },
        },
      }).html;
      const out = body(html);
      expect(out).not.toMatch(/<script/i);
      expect(out).not.toMatch(/\son\w+=["'`]/i);
      expect(out).not.toContain('style="--emf-accent');
      const json = html.match(/data-emf-config>([\s\S]*?)<\/script>/)?.[1] ?? '';
      expect(json).not.toMatch(/<|>/);
      expect(() => JSON.parse(json)).not.toThrow();
    });
  }

  it('fills recall tokens once and never re-expands answer text', () => {
    const html = renderForm(kitchenSink, {
      token: null,
      ending: 'default',
      draft: { ref: 'r', data: { values: { q_name: '{{answer:q_name}}<b>' }, errors: {}, keptFiles: {} } },
    }).html;
    // The done view resolves recall before rendering: the answer stays literal text, escaped, never expanded again.
    expect(html).toContain('<h2 class="emf-ending__title">Thanks, {{answer:q_name}}&#60;b&#62;!</h2>');
  });
});
