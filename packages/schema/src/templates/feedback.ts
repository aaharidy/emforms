/**
 * Template: Feedback
 */

/**
 * Internal Dependencies
 */
import { defaultDisplay, defaultFormSettings } from '../defaults';
import { createField } from '../fields/registry';
import type { FormTemplate } from '../types/template';

/** Star rating, two open questions and an optional follow-up email. */
export const feedbackTemplate: FormTemplate = {
  id: 'core/feedback',
  title: 'Feedback form',
  description: 'A star rating, what people liked and what to improve, and an optional email for a reply.',
  category: 'feedback',
  suggested: { title: 'Your feedback', slug: 'feedback' },
  definition: {
    fields: [
      createField('core/rating', 'q_rating', 'How would you rate your experience?', { required: true }),
      createField('core/long_text', 'q_liked', 'What did you like?', { settings: { rows: 3 } }),
      createField('core/long_text', 'q_improve', 'What should we improve?', { settings: { rows: 3 } }),
      createField('core/yes_no', 'q_contact', 'May we contact you about your feedback?'),
      createField('core/email', 'q_email', 'Your email', { required: true, hiddenByDefault: true }),
    ],
    logic: [
      {
        id: 'r_email',
        when: { op: 'eq', left: { field: 'q_contact' }, right: { value: true } },
        then: [{ show: 'q_email' }],
      },
    ],
    endings: [{ id: 'e_thanks', title: 'Thank you!', body: 'Your feedback helps us get better.' }],
    display: defaultDisplay('classic'),
  },
  settings: defaultFormSettings(),
};
