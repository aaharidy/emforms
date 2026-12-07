/**
 * Fixture: a short conversational survey with show/hide and a jump. Made-up data only.
 */

/**
 * Internal Dependencies
 */
import type { FormRevision } from '@emforms/schema';

/** Conversational NPS survey. */
export const survey: FormRevision = {
  schemaVersion: 1,
  formId: 'frm_01survey',
  rev: 1,
  createdAt: '2026-11-15T10:00:00.000Z',
  spam: { turnstile: false, honeypot: true, minFillMs: 2000 },
  definition: {
    fields: [
      {
        id: 'q_name',
        type: 'core/short_text',
        typeVersion: 1,
        label: 'First, your name?',
        required: true,
        settings: {},
      },
      {
        id: 'q_rec',
        type: 'core/yes_no',
        typeVersion: 1,
        label: 'Hi {{answer:q_name}}, did setup work?',
        required: true,
        settings: {},
      },
      {
        id: 'q_why',
        type: 'core/long_text',
        typeVersion: 1,
        label: 'What went wrong?',
        hiddenByDefault: true,
        settings: { maxLength: 300 },
      },
      {
        id: 'q_color',
        type: 'core/choice',
        typeVersion: 1,
        label: 'Pick a colour',
        required: true,
        settings: {
          display: 'radio',
          multiple: false,
          options: [
            { id: 'red', label: 'Red' },
            { id: 'green', label: 'Green' },
            { id: 'blue', label: 'Blue' },
          ],
        },
      },
      {
        id: 'q_nps',
        type: 'core/nps',
        typeVersion: 1,
        label: 'How likely are you to recommend us?',
        required: true,
        settings: {},
      },
      { id: 'q_more', type: 'core/long_text', typeVersion: 1, label: 'Anything else?', settings: {} },
      {
        id: 'q_bye',
        type: 'core/statement',
        typeVersion: 1,
        label: 'Almost done',
        settings: { body: 'Press Send to finish.', buttonLabel: 'Finish' },
      },
    ],
    logic: [
      { id: 'r_why', when: { op: 'eq', left: { field: 'q_rec' }, right: { value: false } }, then: [{ show: 'q_why' }] },
      {
        id: 'r_fans',
        at: 'q_nps',
        when: { op: 'gte', left: { field: 'q_nps' }, right: { value: 9 } },
        then: [{ jump: 'q_bye' }],
      },
    ],
    endings: [{ id: 'e_done', title: 'Thank you, {{answer:q_name}}', body: 'Your answers are in.' }],
    display: {
      mode: 'conversational',
      layout: 'inline',
      theme: { id: 'core/base' },
      progress: 'bar',
      labels: { submit: 'Send', next: 'OK', back: 'Back' },
    },
  },
};
