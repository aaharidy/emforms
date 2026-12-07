/**
 * JSON Schema Export Tests (Node + workerd)
 */

/**
 * External Dependencies
 */
import { describe, expect, it } from 'vitest';

/**
 * Internal Dependencies
 */
import { CORE_FIELD_TYPES } from './fields';
import { fieldSettingsJsonSchema, formDefinitionJsonSchema, formSettingsJsonSchema } from './json-schema';

describe('formDefinitionJsonSchema', () => {
  const schema = formDefinitionJsonSchema();
  const text = JSON.stringify(schema);

  it('is a draft 2020-12 object schema with a versioned id', () => {
    expect(schema.$schema).toBe('https://json-schema.org/draft/2020-12/schema');
    expect(schema.$id).toBe('urn:emforms:schema:v1:form-definition');
    expect(schema.type).toBe('object');
    expect(schema.required).toEqual(expect.arrayContaining(['fields', 'logic', 'endings', 'display']));
    expect(schema.additionalProperties).toBe(false);
  });

  it('has one typed variant per core field type and the `at` slot on rules', () => {
    for (const type of CORE_FIELD_TYPES) expect(text).toContain(`"const":"${type}"`);
    expect(text).toContain('"at"');
    expect(text).toContain('"var"');
  });

  it('is cached and plain JSON', () => {
    expect(formDefinitionJsonSchema()).toBe(schema);
    expect(JSON.parse(text)).toEqual(schema);
  });
});

describe('other exports', () => {
  it('exports settings and per-type settings schemas', () => {
    expect(formSettingsJsonSchema().$id).toBe('urn:emforms:schema:v1:form-settings');
    expect(fieldSettingsJsonSchema('core/rating')?.properties).toHaveProperty('max');
    expect(fieldSettingsJsonSchema('acme/x')).toBeNull();
  });
});
