/**
 * Submission, Decode and Answer Text Tests (Node + workerd)
 */

/**
 * External Dependencies
 */
import { describe, expect, it } from 'vitest';

/**
 * Internal Dependencies
 */
import { choice, def, f } from '@/fixtures/forms.fixture';
import { jobApplicationTemplate, npsTemplate } from '@/templates';
import { decodeAnswer, decodeAnswers, SEALED_ANSWER_KEY } from './decode';
import { validateSubmission } from './submission';
import { answerToText } from './to-text';

const SHA = 'b'.repeat(64);

describe('validateSubmission', () => {
  const d = def(
    [
      choice('q_role'),
      f('core/url', 'q_site', { hiddenByDefault: true, required: true }),
      f('core/email', 'q_email', { required: true }),
      f('core/hidden', 'h_src', { settings: { source: 'static', defaultValue: 'ads' } }),
    ],
    [{ id: 'r', when: { op: 'eq', left: { field: 'q_role' }, right: { value: 'o_b' } }, then: [{ show: 'q_site' }] }],
  );

  it('keeps visible answers, drops hidden ones and unknown keys, fills static hidden values', () => {
    const r = validateSubmission(d, {
      q_role: 'o_a',
      q_site: 'evil.example.test',
      q_email: 'a@example.test',
      junk: 'x',
      h_src: 'forged',
    });
    expect(r.ok).toBe(true);
    expect(r.answers).toEqual({ q_role: 'o_a', q_email: 'a@example.test', h_src: 'ads' });
  });

  it('requires fields that logic makes visible and reports errors in field order', () => {
    const r = validateSubmission(d, { q_role: 'o_b', q_email: 'nope' });
    expect(r.ok).toBe(false);
    expect(r.errors).toEqual([
      { fieldId: 'q_site', code: 'REQUIRED' },
      { fieldId: 'q_email', code: 'INVALID_EMAIL' },
    ]);
  });

  it('ignores invalid answers when running logic', () => {
    const r = validateSubmission(d, { q_role: 'o_zz', q_email: 'a@example.test' });
    expect(r.state.visible.has('q_site')).toBe(false);
    expect(r.errors).toEqual([{ fieldId: 'q_role', code: 'INVALID_OPTION' }]);
  });

  it('ends early on the job template when the visitor is not eligible', () => {
    const r = validateSubmission(jobApplicationTemplate.definition, {
      q_name: 'Sam Example',
      q_email: 'sam@example.test',
      q_role: 'o_dev',
      q_eligible: 'no',
    });
    expect(r.ok).toBe(true);
    expect(r.state.ending).toBe('e_not_eligible');
    expect(r.state.endsAfter).toBe('q_eligible');
    expect(Object.keys(r.answers)).toEqual(['q_name', 'q_email', 'q_role', 'q_eligible']);
  });

  it('asks eligible applicants for the CV and consent', () => {
    const r = validateSubmission(jobApplicationTemplate.definition, {
      q_name: 'Sam Example',
      q_email: 'sam@example.test',
      q_role: 'o_design',
      q_eligible: 'yes',
      q_cv: [{ key: 'emforms/x.pdf', filename: 'cv.pdf', contentType: 'application/pdf', size: 1000, sha256: SHA }],
    });
    expect(r.errors.map((e) => e.fieldId)).toEqual(['q_portfolio', 'q_consent']);
  });

  it('picks the promoter ending on the NPS template', () => {
    expect(validateSubmission(npsTemplate.definition, { q_score: '10' }).state.ending).toBe('e_promoter');
    expect(validateSubmission(npsTemplate.definition, {}).errors).toEqual([{ fieldId: 'q_score', code: 'REQUIRED' }]);
  });

  it('refuses a visible add-on field without a validator only when it matters', () => {
    const addon = def([{ id: 'q_sig', type: 'acme/sig', typeVersion: 1, label: 'Sign', settings: {} }]);
    expect(validateSubmission(addon, {}).ok).toBe(true);
    expect(validateSubmission(addon, { q_sig: 'x' }).errors).toEqual([
      { fieldId: 'q_sig', code: 'UNSUPPORTED_FIELD_TYPE' },
    ]);
  });
});

describe('decodeAnswer / decodeAnswers', () => {
  const d = def([f('core/number', 'q_n'), choice('q_c', {}, true), f('core/short_text', 'q_t')]);

  it('returns stored values and upgrades old shapes by the field type', () => {
    expect(decodeAnswer(5, d.fields[0], 'q_n')).toBe(5);
    expect(decodeAnswer('7', d.fields[0], 'q_n')).toBe(7);
    expect(decodeAnswer('o_a', d.fields[1], 'q_c')).toBe('o_a');
    expect(decodeAnswer({ bad: true }, d.fields[2], 'q_t')).toBeNull();
    expect(decodeAnswer(undefined, d.fields[2], 'q_t')).toBeNull();
  });

  it('reads sealed answers only through unseal', () => {
    const sealed = { [SEALED_ANSWER_KEY]: 'env' };
    expect(decodeAnswer(sealed, d.fields[2], 'q_t')).toBeNull();
    expect(decodeAnswer(sealed, d.fields[2], 'q_t', { unseal: (s, id) => `${s}:${id}` })).toBe('env:q_t');
  });

  it('lists answers in field order, then answers of removed fields', () => {
    const out = decodeAnswers({ answers: { q_old: 'x', q_t: 'hi', q_n: 1 } }, d);
    expect(out.map((a) => [a.fieldId, a.value, a.field === undefined])).toEqual([
      ['q_n', 1, false],
      ['q_t', 'hi', false],
      ['q_old', 'x', true],
    ]);
  });
});

describe('answerToText', () => {
  it('uses option labels, yes/no labels, file names and translations', () => {
    const c = choice('q_c', {}, true);
    (c.settings as { options: Array<{ id: string; label: string }> }).options[0] = { id: 'o_a', label: '**Apple**' };
    expect(answerToText(c, ['o_a', 'other:Kiwi'])).toBe('Apple, Other: Kiwi');
    expect(answerToText(f('core/yes_no', 'q_y', { settings: { yesLabel: 'Sure' } }), true)).toBe('Sure');
    expect(answerToText(f('core/consent', 'q_k'), true)).toBe('Yes');
    expect(answerToText(undefined, [{ key: 'k', filename: 'a.pdf', contentType: 'x', size: 1, sha256: SHA }])).toBe(
      'a.pdf',
    );
    expect(answerToText(c, 'o_b', { t: (k, fb) => (k === 'q_c.options.o_b' ? 'Banane' : fb) })).toBe('Banane');
    expect(answerToText(f('core/number', 'q_n'), null)).toBe('');
  });
});
