/**
 * i18n Overlay Tests (Node + workerd)
 */

/**
 * External Dependencies
 */
import { describe, expect, it } from 'vitest';

/**
 * Internal Dependencies
 */
import { choice, def, f } from '@/fixtures/forms.fixture';
import type { FormDefinition } from '@/types/form';
import { i18nKeysOf } from './keys';
import { createTranslator, pickLanguage, translateDefinition } from './resolve';

/** A form with an Arabic and a Brazilian Portuguese overlay. */
function form(): FormDefinition {
  const d = def([
    f('core/short_text', 'q_name', { description: 'Full name', settings: { placeholder: 'Sam' } }),
    choice('q_c'),
  ]);
  d.i18n = {
    default: 'en',
    translations: {
      ar: {
        'q_name.label': 'الاسم',
        'q_c.options.o_a': 'أ',
        'labels.submit': 'إرسال',
        'endings.e_thanks.title': 'شكرا',
      },
      'pt-BR': { 'q_name.label': 'Nome', 'q_name.settings.placeholder': '  ' },
    },
  };
  return d;
}

describe('pickLanguage', () => {
  it('matches exact tags, then the primary language, else the default', () => {
    const i18n = form().i18n;
    expect(pickLanguage(i18n, 'AR')).toBe('ar');
    expect(pickLanguage(i18n, ['fr', 'pt-PT'])).toBe('pt-BR');
    expect(pickLanguage(i18n, 'ar-EG')).toBe('ar');
    expect(pickLanguage(i18n, 'de')).toBe('en');
    expect(pickLanguage(undefined, 'ar')).toBe('en');
  });
});

describe('translateDefinition', () => {
  it('translates labels, options, button labels and endings, falling back per key', () => {
    const d = form();
    const ar = translateDefinition(d, 'ar');
    expect(ar.fields[0]?.label).toBe('الاسم');
    expect(ar.fields[0]?.description).toBe('Full name');
    const options = (ar.fields[1]?.settings as { options?: Array<{ label: string }> } | undefined)?.options ?? [];
    expect(options.map((o) => o.label)).toEqual(['أ', 'B']);
    expect(ar.display.labels.submit).toBe('إرسال');
    expect(ar.endings[0]?.title).toBe('شكرا');
    expect(d.fields[0]?.label).toBe('Question q_name');
  });

  it('ignores blank translations and returns the same object for the default language', () => {
    const d = form();
    expect(translateDefinition(d, 'pt-BR').fields[0]?.settings).toMatchObject({ placeholder: 'Sam' });
    expect(translateDefinition(d, 'en')).toBe(d);
    expect(createTranslator(d.i18n, 'xx')('q_name.label', 'fallback')).toBe('fallback');
  });
});

describe('i18nKeysOf', () => {
  it('lists every visitor text with its base value', () => {
    const keys = i18nKeysOf(form());
    expect(keys.get('q_name.settings.placeholder')).toBe('Sam');
    expect(keys.get('q_c.options.o_b')).toBe('B');
    expect(keys.get('labels.next')).toBe('Next');
    expect(keys.has('endings.e_thanks.title')).toBe(true);
  });
});
