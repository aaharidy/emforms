/**
 * Golden Fixture Tests (Node + workerd)
 *
 * Docs saved by every past schemaVersion must still migrate and validate. Never edit an old fixture.
 */

/**
 * External Dependencies
 */
import { describe, expect, it } from 'vitest';

/**
 * Internal Dependencies
 */
import { validateSubmission } from '@/answers';
import { decodeAnswers } from '@/answers/decode';
import { migrateEntryDoc, migrateFormDoc, migrateFormRevision } from '@/migrations';
import { parseEntryDoc, parseFormDoc, parseFormRevision } from '@/zod';
import entryV1 from '../fixtures/schema/v1/entry.json';
import formDocV1 from '../fixtures/schema/v1/form-doc.json';

describe('golden fixtures v1', () => {
  it('migrates and validates the v1 forms doc with no warnings', () => {
    const m = migrateFormDoc(formDocV1);
    expect(m.ok).toBe(true);
    if (!m.ok) return;
    const r = parseFormDoc(m.doc);
    expect(r.ok ? r.warnings : r.issues).toEqual([]);
  });

  it('builds a valid revision from it', () => {
    const rev = {
      schemaVersion: 1,
      formId: 'frm_01JCXZ8Q4N7V3K2M5P6R8T9W0Y',
      rev: 2,
      createdAt: formDocV1.publishedAt,
      definition: formDocV1.draft,
      spam: formDocV1.settings.spam,
    };
    const m = migrateFormRevision(rev);
    expect(m.ok && parseFormRevision(m.doc).ok).toBe(true);
  });

  it('migrates the v1 entry (no schemaVersion) and decodes its answers in field order', () => {
    const m = migrateEntryDoc(entryV1);
    expect(m).toMatchObject({ ok: true, from: 1, migrated: false });
    expect(parseEntryDoc(entryV1).ok).toBe(true);
    const decoded = decodeAnswers(entryV1, formDocV1.draft as never).map((a) => a.fieldId);
    expect(decoded).toEqual(['q_name', 'q_email', 'q_days', 'q_guest', 'q_rate', 'q_terms']);
  });

  it('accepts the stored answers again through the submit check', () => {
    const r = validateSubmission(formDocV1.draft as never, entryV1.answers);
    expect(r.errors).toEqual([]);
    expect(r.answers).toEqual(entryV1.answers);
  });
});
