/**
 * Spine Answers Tests (jsdom): recall tokens in labels name the question (B9)
 */

/**
 * External Dependencies
 */
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

/**
 * Internal Dependencies
 */
import type { Field } from '@emforms/schema';
import { SpineAnswers } from './answers';

/** Two questions; the second recalls the first. */
const FIELDS = [
  { id: 'q_name', type: 'core/short_text', label: 'What is your name?', settings: {} },
  { id: 'q_mail', type: 'core/email', label: 'Your work email, {{answer:q_name}}?', settings: {} },
] as unknown as Field[];

describe('SpineAnswers', () => {
  it('shows "[What is your name?]" instead of the raw recall token', () => {
    render(<SpineAnswers fields={FIELDS} answers={{ q_name: 'Nora Test', q_mail: 'nora@example.test' }} />);
    expect(screen.getByText('Your work email, [What is your name?]?')).toBeTruthy();
    expect(screen.queryByText(/\{\{answer:/)).toBeNull();
  });
});
