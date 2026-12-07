/**
 * Required Message Tests
 */

/**
 * External Dependencies
 */
import { describe, expect, it } from 'vitest';

/**
 * Internal Dependencies
 */
import { renderForm, textSource } from '../../src/ssr';
import { fieldErrorCode, summaryLine } from '../../src/shared/required';
import { kitchenSink } from '../fixtures/kitchen-sink.fixture';

describe('fieldErrorCode', () => {
  it('turns REQUIRED into a message that says what the type needs', () => {
    expect(fieldErrorCode('REQUIRED', 'core/email')).toBe('REQUIRED_EMAIL');
    expect(fieldErrorCode('REQUIRED', 'core/choice')).toBe('REQUIRED_CHOICE');
    expect(fieldErrorCode('REQUIRED', 'core/choice', { multiple: true })).toBe('REQUIRED_MULTI');
    expect(fieldErrorCode('REQUIRED', 'core/nps')).toBe('REQUIRED_SCORE');
    expect(fieldErrorCode('REQUIRED', 'core/consent')).toBe('CONSENT_REQUIRED');
    expect(fieldErrorCode('REQUIRED', 'acme/signature')).toBe('REQUIRED');
    expect(fieldErrorCode('INVALID_EMAIL', 'core/email')).toBe('INVALID_EMAIL');
  });

  it('keeps a site translation of REQUIRED for the per-type texts it did not translate', () => {
    const text = textSource(kitchenSink.definition, 'de', { REQUIRED: 'Bitte beantworten.' });
    expect(text.err('REQUIRED_EMAIL')).toBe('Bitte beantworten.');
    expect(textSource(kitchenSink.definition, 'en').err('REQUIRED_EMAIL')).toBe('Enter your email address.');
  });

  it('no-JS drafts show the per-type text inline and in the summary', () => {
    const { html } = renderForm(kitchenSink, {
      token: 't',
      draft: { ref: 'r', data: { values: {}, errors: { q_email: 'REQUIRED', q_role: 'REQUIRED' }, keptFiles: {} } },
    });
    expect(html).toContain('>Enter your email address.</p>');
    expect(html).toContain('Your role: Choose an answer.</a>');
  });
});

describe('summaryLine', () => {
  it('drops the colon after a label that ends in punctuation', () => {
    expect(summaryLine('How would you rate it?', 'Choose a score.')).toBe('How would you rate it? Choose a score.');
    expect(summaryLine('Name', 'Enter your answer.')).toBe('Name: Enter your answer.');
  });
});
