/**
 * Answer Validation Tests (Node + workerd)
 */

/**
 * External Dependencies
 */
import { describe, expect, it } from 'vitest';

/**
 * Internal Dependencies
 */
import { choice, f } from '@/fixtures/forms.fixture';
import type { Field } from '@/types/field';
import { isFileAccepted } from './file';
import type { AnswerResult } from './result';
import { validateAnswer } from './validate';

/** Shorthand: value or error code. */
function check(field: Field, raw: unknown): unknown {
  const r: AnswerResult = validateAnswer(field, raw);
  return r.ok ? r.value : r.code;
}

const SHA = 'a'.repeat(64);

describe('validateAnswer: text types', () => {
  it('trims, flattens and limits short text', () => {
    const field = f('core/short_text', 'q', { settings: { minLength: 2, maxLength: 5 } });
    expect(check(field, '  ab \n')).toBe('ab');
    expect(check(field, ['abc'])).toBe('abc');
    expect(check(field, 'a')).toBe('TOO_SHORT');
    expect(check(field, 'abcdef')).toBe('TOO_LONG');
    expect(check(field, '   ')).toBeNull();
    expect(check(field, ['a', 'b'])).toBe('INVALID_TYPE');
    expect(check(field, { x: 1 })).toBe('INVALID_TYPE');
    expect(check(f('core/short_text', 'q'), 'x'.repeat(256))).toBe('TOO_LONG');
  });

  it('keeps newlines in long text and strips control characters', () => {
    const field = f('core/long_text', 'q');
    expect(check(field, 'line 1\r\nline 2\u0000')).toBe('line 1\nline 2');
    expect(check(field, 'x'.repeat(10_001))).toBe('TOO_LONG');
  });

  it('checks email shape and lower-cases only the domain', () => {
    const field = f('core/email', 'q');
    expect(check(field, ' Sam.Lee@Example.TEST ')).toBe('Sam.Lee@example.test');
    for (const bad of ['sam', 'sam@', '@example.test', 'sam@example', 'a b@example.test', 'sam@@example.test']) {
      expect(check(field, bad), bad).toBe('INVALID_EMAIL');
    }
  });

  it('checks phones and urls (adds https:// when missing)', () => {
    expect(check(f('core/phone', 'q'), '+20 (2) 1234-5678')).toBe('+20 (2) 1234-5678');
    expect(check(f('core/phone', 'q'), '12')).toBe('INVALID_PHONE');
    expect(check(f('core/phone', 'q'), 'call me')).toBe('INVALID_PHONE');
    expect(check(f('core/url', 'q'), 'shop.example.test/a?b=1')).toBe('https://shop.example.test/a?b=1');
    expect(check(f('core/url', 'q'), 'javascript:alert(1)')).toBe('INVALID_URL');
    expect(check(f('core/url', 'q'), 'https://user@evil.example.test')).toBe('INVALID_URL');
  });

  it('takes hidden values from the definition or the query', () => {
    expect(check(f('core/hidden', 'h', { settings: { source: 'static', defaultValue: 'spring' } }), 'forged')).toBe(
      'spring',
    );
    expect(check(f('core/hidden', 'h', { settings: { source: 'query', param: 'utm_source' } }), ' news ')).toBe('news');
  });
});

describe('validateAnswer: numbers, dates, booleans', () => {
  it('checks number range and step (decimals safe)', () => {
    const field = f('core/number', 'q', { settings: { min: 0, max: 1, step: 0.1 } });
    expect(check(field, '0.3')).toBe(0.3);
    expect(check(field, 0.35)).toBe('STEP_MISMATCH');
    expect(check(field, -1)).toBe('TOO_SMALL');
    expect(check(field, 2)).toBe('TOO_LARGE');
    expect(check(field, 'abc')).toBe('NOT_A_NUMBER');
    expect(check(field, '')).toBeNull();
  });

  it('checks rating, nps and scale bounds as integers', () => {
    expect(check(f('core/rating', 'q'), '5')).toBe(5);
    expect(check(f('core/rating', 'q'), 6)).toBe('OUT_OF_RANGE');
    expect(check(f('core/nps', 'q'), 0)).toBe(0);
    expect(check(f('core/nps', 'q'), 10.5)).toBe('NOT_AN_INTEGER');
    expect(check(f('core/scale', 'q', { settings: { min: 0, max: 4 } }), 0)).toBe(0);
    expect(check(f('core/scale', 'q', { settings: { min: 1, max: 4 } }), 0)).toBe('OUT_OF_RANGE');
  });

  it('checks real dates, date-times and min/max', () => {
    const field = f('core/date', 'q', { settings: { format: 'date', min: '2026-01-01', max: '2026-12-31' } });
    expect(check(field, '2026-02-28')).toBe('2026-02-28');
    expect(check(field, '2026-02-29')).toBe('INVALID_DATE');
    expect(check(field, '2025-12-31')).toBe('DATE_TOO_EARLY');
    expect(check(field, '2027-01-01')).toBe('DATE_TOO_LATE');
    expect(check(f('core/date', 'q', { settings: { format: 'datetime' } }), '2028-02-29T23:59')).toBe(
      '2028-02-29T23:59',
    );
    expect(check(f('core/date', 'q', { settings: { format: 'datetime' } }), '2028-02-29T24:00')).toBe('INVALID_DATE');
  });

  it('reads yes/no words and treats an unticked consent as no answer', () => {
    expect(check(f('core/yes_no', 'q'), 'yes')).toBe(true);
    expect(check(f('core/yes_no', 'q'), false)).toBe(false);
    expect(check(f('core/yes_no', 'q'), 'maybe')).toBe('INVALID_TYPE');
    expect(check(f('core/consent', 'q'), 'on')).toBe(true);
    expect(check(f('core/consent', 'q'), 'false')).toBeNull();
  });
});

describe('validateAnswer: choice and file', () => {
  it('accepts option ids only, dedupes and sorts multiple answers by option order', () => {
    const multi = choice('q', {}, true);
    expect(check(choice('q'), 'o_b')).toBe('o_b');
    expect(check(choice('q'), 'o_zz')).toBe('INVALID_OPTION');
    expect(check(choice('q'), ['o_a', 'o_b'])).toBe('TOO_MANY_SELECTED');
    expect(check(multi, ['o_b', 'o_a', 'o_b'])).toEqual(['o_a', 'o_b']);
    expect(check(multi, [1])).toBe('INVALID_TYPE');
  });

  it('allows one "Other" answer only when the field allows it', () => {
    const other = choice('q', {}, true);
    expect(check(other, ['other:Mine'])).toBe('OTHER_NOT_ALLOWED');
    (other.settings as { allowOther: boolean }).allowOther = true;
    expect(check(other, ['other:  Mine ', 'o_a'])).toEqual(['o_a', 'other:Mine']);
    expect(check(other, ['other:x', 'other:y'])).toBe('TOO_MANY_SELECTED');
  });

  it('checks min/max selected for multiple choice', () => {
    const field = choice('q', {}, true);
    Object.assign(field.settings, { minSelected: 2, maxSelected: 2 });
    expect(check(field, ['o_a'])).toBe('TOO_FEW_SELECTED');
    expect(check(field, ['o_a', 'o_b'])).toEqual(['o_a', 'o_b']);
  });

  it('checks file count, size and type, and refuses SVG/HTML whatever accept says', () => {
    const field = f('core/file', 'q', {
      settings: { accept: ['application/pdf', 'image/*'], maxBytes: 1000, maxFiles: 1 },
    });
    const pdf = { key: 'k1', filename: 'cv.pdf', contentType: 'application/pdf', size: 10, sha256: SHA };
    expect(check(field, [pdf])).toEqual([pdf]);
    expect(check(field, [pdf, { ...pdf, key: 'k2' }])).toBe('TOO_MANY_FILES');
    expect(check(field, [{ ...pdf, size: 2000 }])).toBe('FILE_TOO_LARGE');
    expect(check(field, [{ ...pdf, filename: 'a.svg', contentType: 'image/svg+xml' }])).toBe('FILE_TYPE_NOT_ALLOWED');
    expect(check(field, [{ ...pdf, sha256: 'nope' }])).toBe('INVALID_TYPE');
    expect(
      isFileAccepted({ accept: ['.docx'] }, { filename: 'Letter.DOCX', contentType: 'application/octet-stream' }),
    ).toBe(true);
    expect(isFileAccepted({ accept: ['image/*'] }, { filename: 'x.html', contentType: 'image/png' })).toBe(false);
  });
});

describe('validateAnswer: other types', () => {
  it('drops anything sent for layout types and refuses unknown types', () => {
    expect(check(f('core/statement', 's', { settings: { body: 'x' } }), 'x')).toBeNull();
    expect(check({ id: 'q', type: 'acme/sig', typeVersion: 1, label: 'x', settings: {} }, 'x')).toBe(
      'UNSUPPORTED_FIELD_TYPE',
    );
  });

  it('uses add-on validators and turns a throwing one into INVALID_TYPE', () => {
    const field: Field = { id: 'q', type: 'acme/sig', typeVersion: 1, label: 'x', settings: {} };
    expect(validateAnswer(field, 'ok', { 'acme/sig': () => ({ ok: true, value: 'signed' }) })).toEqual({
      ok: true,
      value: 'signed',
    });
    const boom = () => {
      throw new Error('bad');
    };
    expect(validateAnswer(field, 'ok', { 'acme/sig': boom })).toEqual({ ok: false, code: 'INVALID_TYPE' });
  });
});
