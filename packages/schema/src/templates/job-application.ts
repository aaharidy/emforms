/**
 * Template: Job Application
 */

/**
 * Internal Dependencies
 */
import { defaultDisplay, defaultFormSettings } from '../defaults';
import { createField } from '../fields/registry';
import type { FormTemplate } from '../types/template';

/** Two pages: contact + eligibility, then experience, CV and consent. Not eligible ends after question 5. */
export const jobApplicationTemplate: FormTemplate = {
  id: 'core/job_application',
  title: 'Job application',
  description: 'Contact details, role, work permit check, experience, CV upload and consent.',
  category: 'hr',
  suggested: { title: 'Apply for a job', slug: 'apply' },
  definition: {
    fields: [
      createField('core/short_text', 'q_name', 'Full name', {
        required: true,
        width: 'half',
        settings: { autocomplete: 'name' },
      }),
      createField('core/email', 'q_email', 'Email', { required: true, width: 'half' }),
      createField('core/phone', 'q_phone', 'Phone', { width: 'half' }),
      createField('core/choice', 'q_role', 'Which role are you applying for?', {
        required: true,
        settings: {
          display: 'radio',
          multiple: false,
          options: [
            { id: 'o_dev', label: 'Developer' },
            { id: 'o_design', label: 'Designer' },
            { id: 'o_support', label: 'Customer support' },
          ],
        },
      }),
      createField('core/yes_no', 'q_eligible', 'Are you allowed to work in the country of this job?', {
        required: true,
      }),
      createField('core/page_break', 'p_experience', 'Your experience', { settings: { title: 'Your experience' } }),
      createField('core/number', 'q_years', 'Years of experience', { settings: { min: 0, max: 60, step: 1 } }),
      createField('core/url', 'q_portfolio', 'Portfolio link', {
        required: true,
        hiddenByDefault: true,
        settings: { placeholder: 'https://' },
      }),
      createField('core/file', 'q_cv', 'Your CV', {
        required: true,
        settings: { accept: ['application/pdf', '.doc', '.docx'], maxBytes: 5 * 1_048_576, maxFiles: 1 },
      }),
      createField('core/long_text', 'q_cover', 'Why do you want this job?', { settings: { rows: 5 } }),
      createField('core/date', 'q_start', 'Earliest start date'),
      createField('core/consent', 'q_consent', 'Consent', {
        required: true,
        settings: { text: 'I agree that my application is kept for 6 months for this hiring process.' },
      }),
    ],
    logic: [
      {
        id: 'r_portfolio',
        when: { op: 'eq', left: { field: 'q_role' }, right: { value: 'o_design' } },
        then: [{ show: 'q_portfolio' }],
      },
      {
        id: 'r_not_eligible',
        at: 'q_eligible',
        when: { op: 'eq', left: { field: 'q_eligible' }, right: { value: false } },
        then: [{ ending: 'e_not_eligible' }],
      },
    ],
    endings: [
      {
        id: 'e_thanks',
        title: 'Thanks for applying, {{answer:q_name|and good luck}}!',
        body: 'We read every application and reply within two weeks.',
      },
      {
        id: 'e_not_eligible',
        title: 'Thank you for your interest',
        body: 'This job needs a work permit for its country, so we cannot go on with your application.',
      },
    ],
    display: { ...defaultDisplay('classic'), progress: 'steps' },
  },
  settings: {
    ...defaultFormSettings(),
    retentionDays: 180,
    autoresponder: {
      toField: 'q_email',
      subject: 'We received your application',
      body: 'Hi {{answer:q_name}},\n\nThanks for applying. We will get back to you within two weeks.',
    },
  },
};
