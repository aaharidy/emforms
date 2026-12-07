/**
 * Golden Fixture: every core field type (schemaVersion 1)
 *
 * Two pages, show/hide logic, recall tokens, two endings and an Arabic overlay. Made-up data only.
 */

/**
 * Internal Dependencies
 */
import type { Field, FormDefinition, FormRevision } from '@emforms/schema';

/** Shorthand for a field. */
function f(
  id: string,
  type: Field['type'],
  label: string,
  settings: Record<string, unknown>,
  extra: Partial<Field> = {},
): Field {
  return { id, type, typeVersion: 1, label, settings, ...extra };
}

/** All 17 core types in palette order (page break in the middle). */
export const kitchenSinkFields: Field[] = [
  f(
    'q_name',
    'core/short_text',
    'Your name',
    { autocomplete: 'name', maxLength: 80 },
    { required: true, width: 'half' },
  ),
  f('q_email', 'core/email', 'Work email', { placeholder: 'sam@example.test' }, { required: true, width: 'half' }),
  f('q_phone', 'core/phone', 'Phone', {}, { description: 'We only call about this request.' }),
  f('q_site', 'core/url', 'Website', {}),
  f('q_age', 'core/number', 'Age', { min: 16, max: 120, step: 1, unit: 'years' }),
  f('q_start', 'core/date', 'Start date', { format: 'date', min: '2026-01-01' }),
  f(
    'q_role',
    'core/choice',
    'Your **role**',
    {
      display: 'radio',
      multiple: false,
      allowOther: true,
      options: [
        { id: 'dev', label: 'Developer' },
        { id: 'design', label: 'Designer' },
        { id: 'pm', label: 'Product manager' },
      ],
    },
    { required: true },
  ),
  f('q_tools', 'core/choice', 'Tools you use', {
    display: 'radio',
    multiple: true,
    minSelected: 1,
    maxSelected: 2,
    options: [
      { id: 'astro', label: 'Astro' },
      { id: 'emdash', label: 'EmDash' },
      { id: 'other_cms', label: 'Another CMS' },
    ],
  }),
  f('q_team', 'core/choice', 'Team size', {
    display: 'dropdown',
    multiple: false,
    options: [
      { id: 's', label: '1-5' },
      { id: 'm', label: '6-50' },
      { id: 'l', label: '51+' },
    ],
  }),
  f('q_plan', 'core/choice', 'Pick a plan', {
    display: 'cards',
    multiple: false,
    options: [
      { id: 'basic', label: 'Basic', imageUrl: '/img/basic.png' },
      { id: 'team', label: 'Team', imageUrl: 'javascript:alert(1)' },
    ],
  }),
  f('p_two', 'core/page_break', '', { title: 'Your feedback' }),
  f('q_intro', 'core/statement', 'Thanks, {{answer:q_name}}', {
    body: 'A few short questions. See [our privacy note](/privacy).',
  }),
  f('q_rec', 'core/yes_no', 'Would you recommend us?', {}, { required: true }),
  f('q_why', 'core/long_text', 'What should we fix?', { maxLength: 500, rows: 3 }, { hiddenByDefault: true }),
  f('q_stars', 'core/rating', 'Rate the docs', { max: 5, icon: 'star' }),
  f(
    'q_nps',
    'core/nps',
    'How likely are you to recommend us?',
    { lowLabel: 'Not likely', highLabel: 'Very likely' },
    { required: true },
  ),
  f('q_ease', 'core/scale', 'How easy was setup?', { min: 1, max: 7, lowLabel: 'Hard', highLabel: 'Easy' }),
  f('q_cv', 'core/file', 'Attach a file', {
    accept: ['.pdf', '.docx', 'image/svg+xml'],
    maxBytes: 2_097_152,
    maxFiles: 2,
  }),
  f(
    'q_ok',
    'core/consent',
    'Privacy',
    { text: 'I agree to the [privacy note](https://example.test/privacy).' },
    { required: true },
  ),
  f('q_src', 'core/hidden', '', { source: 'query', param: 'utm_source' }),
];

/** Public definition of the fixture. */
export const kitchenSinkDefinition: FormDefinition = {
  fields: kitchenSinkFields,
  logic: [
    { id: 'r_why', when: { op: 'eq', left: { field: 'q_rec' }, right: { value: false } }, then: [{ show: 'q_why' }] },
  ],
  endings: [
    { id: 'e_thanks', title: 'Thanks, {{answer:q_name}}!', body: 'We read every answer.\n\nYou can close this page.' },
    { id: 'e_later', title: 'Saved', body: 'We will be in touch.', redirectUrl: '/thanks' },
  ],
  display: {
    mode: 'classic',
    layout: 'inline',
    theme: { id: 'core/base', tokens: { accent: '#1f4fd8', radius: '6px' } },
    progress: 'steps',
    labels: { submit: 'Send', next: 'Next', back: 'Back' },
  },
  i18n: {
    default: 'en',
    translations: {
      ar: { 'q_name.label': 'اسمك', 'labels.submit': 'إرسال', 'labels.next': 'التالي', 'labels.back': 'رجوع' },
    },
  },
};

/** Published revision of the fixture. */
export const kitchenSink: FormRevision = {
  schemaVersion: 1,
  formId: 'frm_01kitchen',
  rev: 3,
  createdAt: '2026-11-15T10:00:00.000Z',
  definition: kitchenSinkDefinition,
  spam: { turnstile: false, honeypot: true, minFillMs: 2000 },
};

/** Same definition in another mode. */
export function withMode(rev: FormRevision, mode: 'classic' | 'conversational'): FormRevision {
  return { ...rev, definition: { ...rev.definition, display: { ...rev.definition.display, mode } } };
}
