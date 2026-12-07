/**
 * Template: NPS Survey
 */

/**
 * Internal Dependencies
 */
import { defaultDisplay, defaultFormSettings } from '../defaults';
import { createField } from '../fields/registry';
import type { FormTemplate } from '../types/template';

/** Net Promoter Score, a reason, a follow-up for passives/detractors and a promoter ending. */
export const npsTemplate: FormTemplate = {
  id: 'core/nps',
  title: 'NPS survey',
  description: 'How likely people are to recommend you (0-10), why, and what would make it a 10.',
  category: 'survey',
  suggested: { title: 'Quick question', slug: 'nps' },
  definition: {
    fields: [
      createField('core/nps', 'q_score', 'How likely are you to recommend us to a friend?', { required: true }),
      createField('core/long_text', 'q_reason', "What's the main reason for your score?", { settings: { rows: 3 } }),
      createField('core/long_text', 'q_better', 'What would make it a 10?', {
        hiddenByDefault: true,
        settings: { rows: 3 },
      }),
      createField('core/yes_no', 'q_followup', 'May we follow up with you?'),
      createField('core/email', 'q_email', 'Your email', { required: true, hiddenByDefault: true }),
    ],
    logic: [
      {
        id: 'r_better',
        when: { op: 'lte', left: { field: 'q_score' }, right: { value: 8 } },
        then: [{ show: 'q_better' }],
      },
      {
        id: 'r_email',
        when: { op: 'eq', left: { field: 'q_followup' }, right: { value: true } },
        then: [{ show: 'q_email' }],
      },
      {
        id: 'r_promoter',
        when: { op: 'gte', left: { field: 'q_score' }, right: { value: 9 } },
        then: [{ ending: 'e_promoter' }],
      },
    ],
    endings: [
      { id: 'e_thanks', title: 'Thank you!', body: 'Your answer helps us improve.' },
      {
        id: 'e_promoter',
        title: 'Thank you, that means a lot!',
        body: 'If you have a minute, a short review would help others find us.',
      },
    ],
    display: defaultDisplay('conversational'),
  },
  settings: defaultFormSettings(),
};
