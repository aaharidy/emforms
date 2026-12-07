/**
 * Storage Contract Tests (Node + workerd)
 */

/**
 * External Dependencies
 */
import { describe, expect, it } from 'vitest';

/**
 * Internal Dependencies
 */
import { JSON_FIELD_NAME_PATTERN } from '../ids';
import { INDEX_BUDGET } from '../limits';
import { COLLECTION_NAME_PATTERN, CORE_COLLECTION_NAMES, CORE_COLLECTIONS, countIndexes } from './collections';
import { addonEnabledKey, addonKvKey } from './kv-keys';

describe('CORE_COLLECTIONS', () => {
  it('declares the 7 core collections', () => {
    expect(CORE_COLLECTION_NAMES).toEqual([
      'forms',
      'form_revisions',
      'entries',
      'counters',
      'outbox',
      'connections',
      'jobs',
    ]);
  });

  it('stays inside the index budget with room for Pro', () => {
    expect(countIndexes(CORE_COLLECTIONS)).toBe(2);
    expect(countIndexes(CORE_COLLECTIONS)).toBeLessThan(INDEX_BUDGET);
  });

  it('uses snake_case names and JSON-safe index fields', () => {
    for (const [name, spec] of Object.entries(CORE_COLLECTIONS)) {
      expect(name).toMatch(COLLECTION_NAME_PATTERN);
      for (const index of spec.indexes) {
        for (const field of [index].flat()) expect(field).toMatch(JSON_FIELD_NAME_PATTERN);
      }
    }
  });
});

describe('KV keys', () => {
  it('keeps add-on state outside the add-on space', () => {
    expect(addonEnabledKey('pro')).toBe('state:addons:pro:enabled');
    expect(addonKvKey('pro', 'x').startsWith('addon:pro:')).toBe(true);
  });
});
