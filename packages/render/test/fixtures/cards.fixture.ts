/**
 * Fixture: card choices with and without images, one and many answers. Made-up data only.
 */

/**
 * Internal Dependencies
 */
import type { Field, FormRevision } from '@emforms/schema';

/** A card choice question. */
function cards(id: string, label: string, multiple: boolean, images: boolean, extra: Partial<Field> = {}): Field {
  const names = ['Form builder', 'Entries inbox', 'Reports', 'App integrations'];
  return {
    id,
    type: 'core/choice',
    typeVersion: 1,
    label,
    settings: {
      display: 'cards',
      multiple,
      options: names.map((n, i) => ({
        id: `o_${i}`,
        label: n,
        ...(images ? { imageUrl: `/img/card-${i}.svg` } : {}),
      })),
    },
    ...extra,
  };
}

/** Three card questions (conversational shows one per screen). */
export const cardsForm: FormRevision = {
  schemaVersion: 1,
  formId: 'frm_01cards',
  rev: 1,
  createdAt: '2026-11-15T10:00:00.000Z',
  spam: { turnstile: false, honeypot: true, minFillMs: 0 },
  definition: {
    fields: [
      cards('q_parts', 'Which parts do you use most?', true, false),
      cards('q_main', 'Which one do you use the most?', false, false, { required: true }),
      cards('q_pic', 'Pick a picture', false, true),
    ],
    logic: [],
    endings: [{ id: 'e_done', title: 'Thanks!', body: 'Your answers are in.' }],
    display: {
      mode: 'classic',
      layout: 'inline',
      theme: { id: 'core/base' },
      progress: 'steps',
      labels: { submit: 'Send', next: 'Next', back: 'Back' },
    },
  },
};
