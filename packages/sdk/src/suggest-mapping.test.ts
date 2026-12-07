/**
 * Mapping Suggestion Tests (Node + workerd)
 */

/**
 * External Dependencies
 */
import { describe, expect, it } from 'vitest';

/**
 * Internal Dependencies
 */
import { asksReconnect, fieldHolds, suggestMapping } from './suggest-mapping';
import type { SuggestField, TargetField } from './types';

const FIELDS: SuggestField[] = [
  { id: 'q_first', label: 'First name' },
  { id: 'q_last', label: 'Last name' },
  { id: 'q_contact', label: 'How can we reach you?', type: 'core/email' },
  { id: 'q_mobile', label: 'Mobile number' },
  { id: 'q_company', label: 'Company' },
  { id: 'q_seats', label: 'Seats' },
  { id: 'q_news', label: 'Send me the newsletter' },
];

/** A target field. */
function target(key: string, label: string, extra: Partial<TargetField> = {}): TargetField {
  return { key, label, required: false, type: 'string', ...extra };
}

describe('fieldHolds', () => {
  it('matches by type, label or a sample answer', () => {
    expect(fieldHolds({ id: 'a', label: 'Contact', type: 'core/email' }, 'email')).toBe(true);
    expect(fieldHolds({ id: 'a', label: 'Your e-mail' }, 'email')).toBe(true);
    expect(fieldHolds({ id: 'a', label: 'Reach you at', sample: 'sam@example.test' }, 'email')).toBe(true);
    expect(fieldHolds({ id: 'a', label: 'Username' }, 'name')).toBe(false);
    expect(fieldHolds({ id: 'a', label: 'Full name' }, 'name')).toBe(true);
  });
});

describe('suggestMapping', () => {
  it('applies provider rules, then target hints, then equal labels; each field once', () => {
    const map = suggestMapping(
      FIELDS,
      [target('SEATS', 'Seats', { type: 'number' }), target('mail', 'Email', { type: 'email' })],
      {
        rules: [
          { key: 'email_address', concept: 'email' },
          { key: 'FNAME', concept: 'first_name' },
          { key: 'LNAME', concept: 'last_name' },
          { key: 'PHONE', concept: 'phone' },
          { key: 'consent', concept: 'consent' },
        ],
      },
    );
    expect(map).toEqual({
      email_address: { field: 'q_contact' },
      FNAME: { field: 'q_first' },
      LNAME: { field: 'q_last' },
      PHONE: { field: 'q_mobile' },
      consent: { field: 'q_news' },
      SEATS: { field: 'q_seats' },
    });
  });

  it('reads `suggest` hints on targets and honours byLabel', () => {
    const targets = [target('org', 'Organisation', { suggest: 'company' }), target('field.seats', 'Seats')];
    expect(suggestMapping(FIELDS, targets)).toEqual({
      org: { field: 'q_company' },
      'field.seats': { field: 'q_seats' },
    });
    expect(suggestMapping(FIELDS, targets, { byLabel: (t) => !t.key.startsWith('field.') })).toEqual({
      org: { field: 'q_company' },
    });
  });

  it('suggests nothing for an empty form or unknown targets', () => {
    expect(suggestMapping([], [target('x', 'X')])).toEqual({});
    expect(suggestMapping([{ id: 'q', label: '' }], [target('x', '')])).toEqual({});
  });
});

describe('asksReconnect', () => {
  it('is true for reconnect: true or a *_AUTH_FAILED code, only on failures', () => {
    expect(asksReconnect({ ok: false, retry: false, code: 'MAILCHIMP_AUTH_FAILED', message: 'x' })).toBe(true);
    expect(asksReconnect({ ok: false, retry: false, code: 'X_REFUSED', message: 'x', reconnect: true })).toBe(true);
    expect(asksReconnect({ ok: false, error: 'x', code: 'KIT_AUTH_FAILED' })).toBe(true);
    expect(asksReconnect({ ok: false, retry: false, code: 'X_INVALID', message: 'x' })).toBe(false);
    expect(asksReconnect({ ok: false, error: 'x' })).toBe(false);
    expect(asksReconnect({ ok: true })).toBe(false);
  });
});
