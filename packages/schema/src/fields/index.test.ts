/**
 * Core Field Type List Tests (Node + workerd)
 */

/**
 * External Dependencies
 */
import { describe, expect, it } from 'vitest';

/**
 * Internal Dependencies
 */
import { ID_PATTERN } from '../ids';
import { CORE_FIELD_TYPES, LAYOUT_FIELD_TYPES, PII_FIELD_TYPES } from './index';

describe('CORE_FIELD_TYPES', () => {
  it('lists the 17 core types once each', () => {
    expect(CORE_FIELD_TYPES).toHaveLength(17);
    expect(new Set(CORE_FIELD_TYPES).size).toBe(17);
  });

  it('namespaces every type under core/ with an id-safe name', () => {
    for (const type of CORE_FIELD_TYPES) {
      const [vendor, name] = type.split('/');
      expect(vendor).toBe('core');
      expect(name).toMatch(ID_PATTERN);
    }
  });

  it('keeps layout and pii lists inside the core list', () => {
    for (const type of [...LAYOUT_FIELD_TYPES, ...PII_FIELD_TYPES]) expect(CORE_FIELD_TYPES).toContain(type);
  });
});

describe('ID_PATTERN', () => {
  it('accepts builder ids and refuses unsafe ones', () => {
    expect(ID_PATTERN.test('q_ab12cd34')).toBe(true);
    expect(ID_PATTERN.test('Q_upper')).toBe(false);
    expect(ID_PATTERN.test('1abc')).toBe(false);
    expect(ID_PATTERN.test(`q_${'a'.repeat(40)}`)).toBe(false);
  });
});
