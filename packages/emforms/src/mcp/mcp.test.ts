/**
 * MCP Tool Table Tests (Node + workerd): names, routes, hints, agent-readable schemas, error text, slugs
 */

/**
 * External Dependencies
 */
import { describe, expect, it } from 'vitest';
import { z } from 'zod';

/**
 * Internal Dependencies
 */
import { contactDefinition } from '../../test/fixtures';
import { formatPath, ValidationFailedError } from './errors';
import { TOOL_INPUTS } from './inputs';
import { slugify } from './tools/forms';
import { coreToolTable } from './tools/table';

/** Walks a JSON Schema and returns property paths that have no description. */
function undescribed(schema: Record<string, unknown>, at = ''): string[] {
  const props = (schema.properties ?? {}) as Record<string, Record<string, unknown>>;
  return Object.entries(props).flatMap(([k, v]) => (typeof v.description === 'string' ? [] : [`${at}${k}`]));
}

describe('coreToolTable', () => {
  const table = coreToolTable();

  it('has the §8.1 tools, each on its own private route', () => {
    expect(Object.keys(table).sort()).toEqual([
      'create_form',
      'delete_entries',
      'get_entry',
      'get_form',
      'get_form_report',
      'list_entries',
      'list_forms',
      'publish_form',
      'update_form_draft',
    ]);
    for (const [name, tool] of Object.entries(table)) {
      expect(tool.route).toBe(`mcp/${name}`);
      expect(name).toMatch(/^[a-zA-Z0-9_-]+$/);
      expect(tool.description.length).toBeGreaterThan(40);
    }
  });

  it('marks only publish and delete as destructive', () => {
    const destructive = Object.entries(table).filter(([, t]) => t.destructive);
    expect(destructive.map(([n]) => n).sort()).toEqual(['delete_entries', 'publish_form']);
  });

  it('converts every input to JSON Schema the way the MCP SDK does, with a description on every field', () => {
    for (const [name, tool] of Object.entries(table)) {
      const json = z.toJSONSchema(tool.input, { target: 'draft-2020-12', io: 'input' }) as Record<string, unknown>;
      expect(json.type, name).toBe('object');
      expect(undescribed(json), name).toEqual([]);
    }
  });

  it('accepts a real definition in create_form and refuses unknown keys', () => {
    expect(TOOL_INPUTS.create_form.safeParse({ title: 'Contact', definition: contactDefinition() }).success).toBe(true);
    expect(TOOL_INPUTS.create_form.safeParse({ title: 'Contact', publish: true }).success).toBe(false);
    expect(TOOL_INPUTS.list_entries.safeParse({ formId: 'frm_01JD0000000000000000000000' }).success).toBe(false);
    expect(TOOL_INPUTS.list_forms.safeParse({ limit: 51 }).success).toBe(false);
  });
});

describe('ValidationFailedError', () => {
  it('names the path and the fix, and keeps every issue in details', () => {
    const issues = Array.from({ length: 7 }, (_, i) => ({
      path: ['fields', i, 'id'],
      code: 'BAD_ID',
      message: 'Use ^[a-z][a-z0-9_]{0,30}$, e.g. "q_email".',
    }));
    const e = new ValidationFailedError(issues, 'definition');
    expect(e.status).toBe(422);
    expect(e.message).toMatch(/^Fix 7 problems: `definition\.fields\[0\]\.id`: Use/);
    expect(e.message).toContain('(+2 more)');
    expect((e.details as { errors: unknown[] }).errors.length).toBe(7);
    expect(formatPath(['a', 0, 'b'])).toBe('a[0].b');
  });
});

describe('slugify', () => {
  it('makes a safe slug or falls back', () => {
    expect(slugify('Contact us — Café!')).toBe('contact-us-cafe');
    expect(slugify('!!!')).toBe('form');
    expect(slugify('a'.repeat(90)).length).toBeLessThanOrEqual(60);
  });
});
