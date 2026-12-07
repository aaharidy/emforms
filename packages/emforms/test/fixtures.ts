/**
 * Test Fixtures
 *
 * A contact form with text, email, a capped long text, a choice with "Other" and a file field. Made-up data only.
 */

/**
 * Internal Dependencies
 */
import {
  createEmptyDefinition,
  createField,
  defaultFormSettings,
  type FormDefinition,
  type FormSettings,
} from '@emforms/schema';
import type { EngineDeps } from '@/engine/deps';
import { createForm, publishForm } from '@/engine/forms';
import { issueToken } from '@/security';

/** Contact form definition. */
export function contactDefinition(): FormDefinition {
  const def = createEmptyDefinition();
  def.fields = [
    createField('core/short_text', 'q_name', 'Your name', { required: true }),
    createField('core/email', 'q_email', 'Email', { required: true }),
    createField('core/long_text', 'q_msg', 'Message', { settings: { maxLength: 40 } }),
    createField('core/choice', 'q_topic', 'Topic', {
      settings: {
        display: 'radio',
        multiple: false,
        allowOther: true,
        options: [
          { id: 'sales', label: 'Sales' },
          { id: 'help', label: 'Help' },
        ],
      },
    }),
    createField('core/file', 'q_cv', 'CV', {
      settings: { accept: ['.pdf', '.png'], maxBytes: 1_048_576, maxFiles: 2 },
    }),
  ];
  return def;
}

/** Contact form settings: one notification + an autoresponder. */
export function contactSettings(): FormSettings {
  const s = defaultFormSettings();
  s.notify = [{ to: ['owner@example.test'], subject: 'New message from {{answer:q_name}}', includeAnswers: true }];
  s.autoresponder = { toField: 'q_email', subject: 'Thanks', body: 'We got your message, {{answer:q_name}}.' };
  s.spam = { turnstile: false, honeypot: true, minFillMs: 2000 };
  return s;
}

/** Creates + publishes the contact form; returns its id. */
export async function seedContact(deps: EngineDeps, slug = 'contact', settings = contactSettings()): Promise<string> {
  const created = await createForm(deps, { title: 'Contact', slug, definition: contactDefinition(), settings });
  if (!created.ok) throw new Error(created.code);
  const published = await publishForm(deps, created.id);
  if (!published.ok) throw new Error(published.code);
  return created.id;
}

/** A token issued `ageMs` ago. */
export function tokenAged(deps: EngineDeps, formId: string, ageMs: number, rev = 1): Promise<string> {
  return issueToken(deps.keys, formId, rev, Date.now() - ageMs);
}

/** Builds a multipart body (no-JS path). */
export function multipart(
  fields: Array<[string, string]>,
  files: Array<{ name: string; filename: string; type: string; bytes: Uint8Array }> = [],
): { body: Uint8Array; contentType: string } {
  const boundary = '----emformstest7MA4YWxkTrZu0gW';
  const enc = new TextEncoder();
  const chunks: Uint8Array[] = [];
  for (const [name, value] of fields) {
    chunks.push(enc.encode(`--${boundary}\r\nContent-Disposition: form-data; name="${name}"\r\n\r\n${value}\r\n`));
  }
  for (const f of files) {
    chunks.push(
      enc.encode(
        `--${boundary}\r\nContent-Disposition: form-data; name="${f.name}"; filename="${f.filename}"\r\nContent-Type: ${f.type}\r\n\r\n`,
      ),
    );
    chunks.push(f.bytes, enc.encode('\r\n'));
  }
  chunks.push(enc.encode(`--${boundary}--\r\n`));
  const size = chunks.reduce((n, c) => n + c.byteLength, 0);
  const body = new Uint8Array(size);
  let at = 0;
  for (const c of chunks) {
    body.set(c, at);
    at += c.byteLength;
  }
  return { body, contentType: `multipart/form-data; boundary=${boundary}` };
}

/** A tiny valid PDF header. */
export const PDF_BYTES = new TextEncoder().encode('%PDF-1.4\n% test file\n');
