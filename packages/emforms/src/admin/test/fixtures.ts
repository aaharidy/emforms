/**
 * Admin Test Fixtures
 *
 * Made-up forms and entries (`@example.test` data only).
 */

/**
 * Internal Dependencies
 */
import { createEmptyDefinition, createField } from '@emforms/schema';
import type { EntryDoc, FormDoc } from '@emforms/schema';
import type { FormDetail } from '@/routes/admin/types';

/** Form id used in tests. */
export const FORM_ID = 'frm_01ABCDEFGHJKMNPQRSTVWXYZ00';

/** A small published contact form. */
export function formDoc(over: Partial<FormDoc> = {}): FormDoc {
  const draft = createEmptyDefinition('classic');
  draft.fields = [
    createField('core/short_text', 'q_name', 'Your name', { required: true }),
    createField('core/email', 'q_email', 'Email'),
    createField('core/choice', 'q_topic', 'Topic', {
      settings: {
        display: 'radio',
        multiple: false,
        options: [
          { id: 'o_help', label: 'Help' },
          { id: 'o_sales', label: 'Sales' },
        ],
      },
    }),
  ];
  return {
    schemaVersion: 1,
    slug: 'contact',
    title: 'Contact',
    status: 'published',
    publishedRev: 1,
    draft,
    settings: {
      notify: [],
      integrations: [],
      spam: { turnstile: false, honeypot: true, minFillMs: 2000 },
      retentionDays: null,
    },
    createdAt: '2026-11-01T10:00:00.000Z',
    updatedAt: '2026-11-14T10:00:00.000Z',
    publishedAt: '2026-11-01T10:00:00.000Z',
    ...over,
  };
}

/** `forms/get` answer. */
export function formDetail(over: Partial<FormDoc> = {}): FormDetail {
  return { id: FORM_ID, doc: formDoc(over), revision: '1', unpublishedChanges: false };
}

/** One entry doc. */
export function entryDoc(over: Partial<EntryDoc> = {}): EntryDoc {
  return {
    formId: FORM_ID,
    formRev: 1,
    status: 'new',
    spamReason: null,
    starred: false,
    createdAt: '2026-11-15T09:00:00.000Z',
    expiresAt: null,
    subjectHash: null,
    answers: { q_name: 'Lena Example', q_email: 'lena@example.test', q_topic: 'o_sales' },
    files: [],
    meta: { device: 'desktop', durationMs: 42000 },
    consents: [],
    ext: {},
    ...over,
  };
}
