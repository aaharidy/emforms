/**
 * Autoresponder Message Tests
 */

/**
 * External Dependencies
 */
import { describe, expect, it } from 'vitest';

/**
 * Internal Dependencies
 */
import { createEmptyDefinition, createField, defaultFormSettings, type EntryDoc, type FormDoc } from '@emforms/schema';
import type { FormRevision } from '@emforms/schema';
import { autoresponderMessage } from './email';

/** A form whose autoresponder writes to the address in `q_email`. */
function fixture(): { form: FormDoc; revision: FormRevision; entry: EntryDoc } {
  const definition = createEmptyDefinition();
  definition.fields = [createField('core/email', 'q_email', 'Email')];
  const settings = defaultFormSettings();
  settings.autoresponder = { toField: 'q_email', subject: 'Thanks', body: 'We got it.' };
  const form = { title: 'Contact', settings } as FormDoc;
  const revision = { definition } as FormRevision;
  const entry = { answers: { q_email: 'sam@example.test' } } as unknown as EntryDoc;
  return { form, revision, entry };
}

describe('autoresponderMessage', () => {
  it('sets the site reply-to address when one is set', () => {
    const { form, revision, entry } = fixture();
    expect(autoresponderMessage(form, revision, entry, 'team@example.test')).toMatchObject({
      to: 'sam@example.test',
      replyTo: 'team@example.test',
    });
  });

  it('leaves Reply-To out without a setting or with a bad address', () => {
    const { form, revision, entry } = fixture();
    expect(autoresponderMessage(form, revision, entry)).not.toHaveProperty('replyTo');
    expect(autoresponderMessage(form, revision, entry, 'not an address\r\nBcc: x@example.test')).not.toHaveProperty(
      'replyTo',
    );
  });
});
