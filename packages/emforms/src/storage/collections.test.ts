/**
 * Core Storage and Cron Name Tests (Node + workerd)
 */

/**
 * External Dependencies
 */
import { describe, expect, it } from 'vitest';

/**
 * Internal Dependencies
 */
import { countIndexes, INDEX_BUDGET } from '@emforms/schema';
import { CORE_CRON_TASKS, CRON_TASK_PATTERN } from '@/plugin/cron-tasks';
import { coreStorage } from './collections';

describe('coreStorage', () => {
  it('declares the core collections inside the index budget', () => {
    const storage = coreStorage();
    expect(Object.keys(storage)).toContain('entries');
    expect(storage.entries?.indexes).toEqual([['formId', 'status', 'createdAt']]);
    expect(countIndexes(storage)).toBeLessThanOrEqual(INDEX_BUDGET);
  });
});

describe('CORE_CRON_TASKS', () => {
  it('uses only names EmDash accepts', () => {
    for (const name of Object.keys(CORE_CRON_TASKS)) expect(name).toMatch(CRON_TASK_PATTERN);
  });
});
