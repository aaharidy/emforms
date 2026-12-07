/**
 * Markup, Theme Tokens and i18n Tests (Node + workerd)
 */

/**
 * External Dependencies
 */
import { describe, expect, it } from 'vitest';

/**
 * Internal Dependencies
 */
import { directionOf, isSafeHref, isSafeTokenValue, markup, plainInline, renderForm, tokenStyle } from '../../src/ssr';
import { kitchenSink } from '../fixtures/kitchen-sink.fixture';

/** Renders markup with a fixed recall map. */
function md(src: string): string {
  return markup(src, (id) => (id === 'q_name' ? 'Sam' : ''), '(new tab)').__html;
}

describe('markup', () => {
  it('renders bold, italic, links and recall', () => {
    expect(md('**Hi** _there_ {{answer:q_name}}')).toBe(
      '<strong>Hi</strong> <em>there</em> <span class="emf-recall" data-emf-recall="q_name">Sam</span>',
    );
    expect(md('[docs](https://example.test/a)')).toBe(
      '<a href="https://example.test/a" target="_blank" rel="noopener noreferrer">docs<span class="emf-sr"> (new tab)</span></a>',
    );
  });

  it('renders a recall fallback until the answer is known', () => {
    expect(md('Hi {{answer:q_x|there}}')).toBe(
      'Hi <span class="emf-recall" data-emf-recall="q_x" data-emf-fallback="there">there</span>',
    );
    expect(md('Hi {{answer:q_name|there}}')).toContain('>Sam</span>');
  });

  it('keeps snake_case words and unsafe links as text', () => {
    expect(md('use snake_case_names')).toBe('use snake_case_names');
    expect(md('[x](javascript:alert(1))')).toBe('[x](javascript:alert(1))');
    expect(md('[x](//evil.example.test)')).toBe('[x](//evil.example.test)');
  });

  it('stops at the nesting limit', () => {
    expect(md('**_**_**x**_**_**')).not.toContain('undefined');
  });

  it('gives plain text for summaries', () => {
    expect(plainInline('Your **role** {{answer:q_x}}', () => 'Dev')).toBe('Your role Dev');
  });

  it('allows only http(s), mailto and same-site URLs', () => {
    for (const ok of ['https://example.test', 'mailto:a@example.test', '/p', '#x'])
      expect(isSafeHref(ok), ok).toBe(true);
    for (const bad of ['javascript:x', 'data:text/html,x', '//x.example.test', 'vbscript:x', '/a b', './a'])
      expect(isSafeHref(bad), bad).toBe(false);
  });
});

describe('theme tokens', () => {
  it('keeps colours, lengths and font lists', () => {
    expect(tokenStyle({ accent: 'oklch(55% 0.2 260)', radius: '12px', font: '"Inter", sans-serif' })).toBe(
      '--emf-accent:oklch(55% 0.2 260);--emf-radius:12px;--emf-font:"Inter", sans-serif',
    );
  });

  it('drops anything that could load or inject CSS', () => {
    for (const bad of [
      'red;background:url(x)',
      'url(https://x.example.test)',
      'expression(alert(1))',
      'a}b',
      'image-set(x)',
      '\\61',
    ]) {
      expect(isSafeTokenValue(bad), bad).toBe(false);
    }
    expect(tokenStyle({ accent: 'red;x:y' })).toBeNull();
  });

  it('gives a custom hex accent readable button text in every scheme (WCAG 1.4.3)', () => {
    expect(tokenStyle({ accent: '#1f4fd8' })).toBe('--emf-accent:#1f4fd8;--emf-accent-text:#ffffff');
    expect(tokenStyle({ accent: '#fd5' })).toBe('--emf-accent:#fd5;--emf-accent-text:#10131a');
    expect(tokenStyle({ accent: 'oklch(55% 0.2 260)' })).toBe('--emf-accent:oklch(55% 0.2 260)');
  });
});

describe('i18n and direction', () => {
  it('detects right-to-left languages', () => {
    for (const rtl of ['ar', 'ar-EG', 'he', 'fa', 'ur', 'ku-Arab']) expect(directionOf(rtl), rtl).toBe('rtl');
    for (const ltr of ['en', 'de-DE', 'tr', 'ku']) expect(directionOf(ltr), ltr).toBe('ltr');
  });

  it('renders the overlay language with rtl and translated labels', () => {
    const html = renderForm(kitchenSink, { token: null, lang: 'ar' }).html;
    expect(html).toContain('lang="ar" dir="rtl"');
    expect(html).toContain('<span class="emf-title">اسمك</span>');
    expect(html).toContain('data-emf-submit>إرسال</button>');
    expect(html).toContain('name="_lang" value="ar"');
  });

  it('lets the site override visitor messages', () => {
    const html = renderForm(kitchenSink, {
      token: null,
      messages: { optional: '(freiwillig)', REQUIRED: 'Pflichtfeld.' },
    }).html;
    expect(html).toContain('> (freiwillig)</span>');
    expect(html).toContain('"REQUIRED":"Pflichtfeld."');
  });
});
