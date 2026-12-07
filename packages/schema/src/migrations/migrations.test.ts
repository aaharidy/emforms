/**
 * Migration Framework Tests (Node + workerd)
 *
 * Uses a sample v1 → v2 step (test only) to prove the runner; v1 itself has no steps.
 */

/**
 * External Dependencies
 */
import { describe, expect, it } from 'vitest';

/**
 * Internal Dependencies
 */
import { def, f } from '@/fixtures/forms.fixture';
import { CORE_TEMPLATES } from '@/templates';
import type { Field } from '@/types/field';
import { CURRENT_SCHEMA_VERSION, migrateEntryDoc, migrateFormDoc, migrateFormRevision, upgradeFields } from './index';
import { createMigrator, type MigrationStep } from './runner';

/** Sample step: v2 renames `display.progress: "steps"` to `"dots"` and adds `display.align`. */
const v1ToV2: MigrationStep = {
  from: 1,
  to: 2,
  /** Renames the progress style and adds align. */
  up(doc) {
    const d = doc as { draft: { display: Record<string, unknown> } };
    if (d.draft.display.progress === 'steps') d.draft.display.progress = 'dots';
    d.draft.display.align ??= 'start';
    return d;
  },
};

/** A v1 forms doc from a template. */
function v1Doc() {
  const t = CORE_TEMPLATES[3];
  if (!t) throw new Error('template missing');
  return {
    schemaVersion: 1,
    slug: t.suggested.slug,
    title: t.suggested.title,
    status: 'draft',
    publishedRev: null,
    draft: t.definition,
    settings: t.settings,
    createdAt: '2026-11-15T10:00:00.000Z',
    updatedAt: '2026-11-15T10:00:00.000Z',
    publishedAt: null,
  };
}

/** Field ids of a doc's draft. */
const ids = (doc: unknown) =>
  ((doc as { draft?: { fields?: Array<{ id: string }> } }).draft?.fields ?? []).map((x) => x.id);

describe('createMigrator (sample v1 → v2)', () => {
  const migrator = createMigrator<Record<string, unknown>>({ current: 2, steps: [v1ToV2], fieldIds: ids });

  it('upgrades a v1 doc without touching the input, and keeps field ids', () => {
    const input = v1Doc();
    const before = JSON.stringify(input);
    const r = migrator.migrate(input);
    expect(r.ok && r.migrated).toBe(true);
    if (!r.ok) return;
    expect(r.doc.schemaVersion).toBe(2);
    expect((r.doc.draft as { display: Record<string, unknown> }).display).toMatchObject({
      progress: 'dots',
      align: 'start',
    });
    expect(ids(r.doc)).toEqual(ids(input));
    expect(JSON.stringify(input)).toBe(before);
  });

  it('is idempotent: a current doc comes back as-is', () => {
    const first = migrator.migrate(v1Doc());
    if (!first.ok) throw new Error('expected ok');
    const second = migrator.migrate(first.doc);
    expect(second).toEqual({ ok: true, doc: first.doc, from: 2, migrated: false });
  });

  it('refuses newer docs (read-only mode) and junk, without throwing', () => {
    expect(migrator.migrate({ ...v1Doc(), schemaVersion: 3 })).toMatchObject({
      ok: false,
      code: 'SCHEMA_TOO_NEW',
      from: 3,
    });
    for (const junk of [null, 'x', [], {}, { schemaVersion: 0 }, { schemaVersion: 1.5 }]) {
      expect(migrator.migrate(junk)).toMatchObject({ ok: false, code: 'INVALID_DOC' });
    }
  });

  it('reports a step that throws or changes field ids', () => {
    const boom = createMigrator({
      current: 2,
      steps: [
        {
          from: 1,
          to: 2,
          up: () => {
            throw new Error('x');
          },
        },
      ],
    });
    expect(boom.migrate({ schemaVersion: 1 })).toMatchObject({ ok: false, code: 'MIGRATION_FAILED' });
    const renamer: MigrationStep = {
      from: 1,
      to: 2,
      /** Breaks the id rule on purpose. */
      up(doc) {
        const d = doc as { draft: { fields: Array<{ id: string }> } };
        if (d.draft.fields[0]) d.draft.fields[0].id = 'q_renamed';
        return d;
      },
    };
    expect(createMigrator({ current: 2, steps: [renamer], fieldIds: ids }).migrate(v1Doc())).toMatchObject({
      ok: false,
      code: 'FIELD_IDS_CHANGED',
    });
  });

  it('refuses a broken step chain at creation', () => {
    expect(() => createMigrator({ current: 3, steps: [v1ToV2] })).toThrow();
    expect(() => createMigrator({ current: 2, steps: [{ ...v1ToV2, from: 2, to: 3 }] })).toThrow();
  });
});

describe('v1 baseline migrators', () => {
  it('pass current docs through and treat entries without schemaVersion as v1', () => {
    expect(CURRENT_SCHEMA_VERSION).toBe(1);
    expect(migrateFormDoc(v1Doc())).toMatchObject({ ok: true, migrated: false });
    expect(migrateFormRevision({ schemaVersion: 1, definition: { fields: [] } })).toMatchObject({
      ok: true,
      migrated: false,
    });
    expect(migrateEntryDoc({ formId: 'frm_x', answers: {} })).toMatchObject({ ok: true, from: 1 });
    expect(migrateFormDoc({ ...v1Doc(), schemaVersion: 2 })).toMatchObject({ ok: false, code: 'SCHEMA_TOO_NEW' });
  });
});

describe('upgradeFields', () => {
  it('upgrades add-on settings by typeVersion and reports fields it cannot upgrade', () => {
    const sig: Field = { id: 'q_sig', type: 'acme/sig', typeVersion: 1, label: 'Sign', settings: { colour: 'blue' } };
    const old: Field = { id: 'q_old', type: 'acme/old', typeVersion: 1, label: 'Old', settings: {} };
    const d = def([f('core/short_text', 'q_a'), sig, old]);
    const r = upgradeFields(d, {
      'acme/sig': { typeVersion: 2, migrateSettings: (s) => ({ pen: (s as { colour: string }).colour }) },
      'acme/old': { typeVersion: 2 },
    });
    expect(r.changed).toBe(true);
    expect(r.failed).toEqual(['q_old']);
    expect(r.definition.fields[1]).toMatchObject({ id: 'q_sig', typeVersion: 2, settings: { pen: 'blue' } });
    expect(d.fields[1]?.typeVersion).toBe(1);
    expect(upgradeFields(def([f('core/email', 'q_e')])).changed).toBe(false);
  });
});
