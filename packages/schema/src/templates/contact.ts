/**
 * Template: Contact
 */

/**
 * Internal Dependencies
 */
import { defaultDisplay, defaultFormSettings } from '../defaults';
import { createField } from '../fields/registry';
import type { FormTemplate } from '../types/template';

/** Name, email, topic and message, with a confirmation email. */
export const contactTemplate: FormTemplate = {
  id: 'core/contact',
  title: 'Contact form',
  description: 'Name, email, topic and message, with a confirmation email to the sender.',
  category: 'contact',
  suggested: { title: 'Contact us', slug: 'contact' },
  definition: {
    fields: [
      createField('core/short_text', 'q_name', 'Your name', {
        required: true,
        width: 'half',
        settings: { autocomplete: 'name', maxLength: 120 },
      }),
      createField('core/email', 'q_email', 'Email', {
        required: true,
        width: 'half',
        settings: { placeholder: 'you@example.test' },
      }),
      createField('core/choice', 'q_topic', 'What is it about?', {
        settings: {
          display: 'dropdown',
          multiple: false,
          options: [
            { id: 'o_question', label: 'A question' },
            { id: 'o_support', label: 'Help with an order' },
            { id: 'o_feedback', label: 'Feedback' },
            { id: 'o_other', label: 'Something else' },
          ],
        },
      }),
      createField('core/long_text', 'q_message', 'Message', { required: true, settings: { rows: 6, maxLength: 5000 } }),
    ],
    logic: [],
    endings: [
      { id: 'e_thanks', title: 'Thanks, {{answer:q_name|friend}}!', body: 'We got your message and will reply soon.' },
    ],
    display: defaultDisplay('classic'),
  },
  settings: {
    ...defaultFormSettings(),
    autoresponder: {
      toField: 'q_email',
      subject: 'We got your message',
      body: 'Hi {{answer:q_name}},\n\nThanks for writing to us. We will reply soon.',
    },
  },
};
