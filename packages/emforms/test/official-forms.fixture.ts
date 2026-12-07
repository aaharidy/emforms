/**
 * Official Forms Plugin Fixtures
 *
 * Hand-made data in the shape `@emdash-cms/plugin-forms` 0.2.x returns from `forms/list` and `submissions/list`.
 * Made-up names and `@example.test` addresses only.
 */

/** A two-page contact form that uses every official field type. */
export function officialContactForm() {
  return {
    id: '01JOFFICIALFORM0000000001',
    name: 'Contact us',
    slug: 'contact',
    status: 'active',
    submissionCount: 3,
    createdAt: '2026-10-01T09:00:00.000Z',
    updatedAt: '2026-10-02T09:00:00.000Z',
    lastSubmissionAt: '2026-10-05T09:00:00.000Z',
    pages: [
      {
        title: 'About you',
        fields: [
          {
            id: 'f1',
            type: 'text',
            label: 'Full name',
            name: 'full-name',
            required: true,
            width: 'half',
            validation: { maxLength: 80, pattern: '^[A-Za-z ]+$' },
          },
          { id: 'f2', type: 'email', label: 'Email', name: 'email', required: true, width: 'half' },
          { id: 'f3', type: 'tel', label: 'Phone', name: 'phone', required: false, width: 'full' },
          {
            id: 'f4',
            type: 'select',
            label: 'Topic',
            name: 'topic',
            required: true,
            width: 'full',
            options: [
              { label: 'Sales', value: 'sales' },
              { label: 'Support', value: 'support' },
            ],
          },
          {
            id: 'f5',
            type: 'textarea',
            label: 'Order number',
            name: 'order',
            required: false,
            width: 'full',
            validation: { minLength: 3 },
            condition: { field: 'topic', op: 'eq', value: 'support' },
          },
        ],
      },
      {
        title: 'Details',
        fields: [
          {
            id: 'f6',
            type: 'checkbox-group',
            label: 'Products',
            name: 'products',
            required: false,
            width: 'full',
            options: [
              { label: 'Widget', value: 'widget' },
              { label: 'Gadget', value: 'gadget' },
            ],
          },
          {
            id: 'f7',
            type: 'number',
            label: 'Team size',
            name: 'team',
            required: false,
            width: 'half',
            validation: { min: 1, max: 500 },
          },
          { id: 'f8', type: 'date', label: 'Start date', name: 'start', required: false, width: 'half' },
          { id: 'f9', type: 'url', label: 'Website', name: 'site', required: false, width: 'full' },
          {
            id: 'f10',
            type: 'radio',
            label: 'Reply by',
            name: 'reply',
            required: false,
            width: 'full',
            options: [
              { label: 'Email', value: 'email' },
              { label: 'Phone', value: 'phone' },
            ],
          },
          {
            id: 'f11',
            type: 'file',
            label: 'Attachment',
            name: 'file',
            required: false,
            width: 'full',
            validation: { accept: '.pdf,.png', maxFileSize: 20_000_000 },
          },
          {
            id: 'f12',
            type: 'hidden',
            label: 'Campaign',
            name: 'utm',
            required: false,
            width: 'full',
            defaultValue: 'autumn',
          },
          {
            id: 'f13',
            type: 'checkbox',
            label: 'Send me news',
            name: 'news',
            required: false,
            width: 'full',
            defaultValue: 'on',
          },
        ],
      },
    ],
    settings: {
      confirmationMessage: 'Thanks, we will reply soon.',
      notifyEmails: ['team@example.test'],
      digestEnabled: true,
      digestHour: 9,
      autoresponder: { subject: 'We got it', body: 'Thanks for writing.' },
      webhookUrl: 'https://hooks.example.test/official',
      retentionDays: 90,
      spamProtection: 'turnstile',
      submitLabel: 'Send',
      nextLabel: 'Continue',
      prevLabel: 'Go back',
    },
  };
}

/** A form with a field type the importer does not know (it is reported and skipped). */
export function officialOddForm() {
  return {
    id: '01JOFFICIALFORM0000000002',
    name: 'Odd one',
    slug: 'contact',
    status: 'paused',
    submissionCount: 0,
    pages: [
      {
        fields: [
          { id: 'g1', type: 'signature', label: 'Sign here', name: 'sig', required: false, width: 'full' },
          { id: 'g2', type: 'text', label: 'Name', name: '1st name', required: false, width: 'full' },
        ],
      },
    ],
    settings: {
      confirmationMessage: '',
      notifyEmails: [],
      digestEnabled: false,
      digestHour: 0,
      retentionDays: 0,
      spamProtection: 'none',
      submitLabel: 'Go',
    },
  };
}

/** Submissions of the contact form. */
export function officialSubmissions() {
  const base = { formId: '01JOFFICIALFORM0000000001', starred: false };
  return [
    {
      ...base,
      id: '01JOFFICIALSUB00000000001',
      status: 'new',
      createdAt: '2026-10-03T10:00:00.000Z',
      data: {
        'full-name': 'Mia Example',
        email: 'mia@example.test',
        topic: 'support',
        order: 'A-100',
        products: ['widget', 'gadget'],
        team: 12,
        news: true,
        utm: 'autumn',
      },
      files: [{ fieldName: 'file', filename: 'a.pdf', contentType: 'application/pdf', size: 10, mediaId: 'med_1' }],
      meta: { ip: '203.0.113.7', userAgent: 'Test', referer: null, country: 'DE' },
      notes: 'Called back',
    },
    {
      ...base,
      id: '01JOFFICIALSUB00000000002',
      status: 'read',
      starred: true,
      createdAt: '2026-10-04T10:00:00.000Z',
      data: {
        'full-name': 'Noa Example',
        email: 'noa@example.test',
        topic: 'sales',
        reply: 'phone',
        removed: 'old field',
      },
      meta: { ip: null, userAgent: null, referer: null, country: null },
    },
    {
      ...base,
      id: '01JOFFICIALSUB00000000003',
      status: 'archived',
      createdAt: '2026-10-04T12:00:00.000Z',
      data: { 'full-name': 'Ola Example', email: 'ola@example.test', topic: 'sales' },
      meta: { ip: null, userAgent: null, referer: null, country: 'XX1' },
    },
  ];
}
