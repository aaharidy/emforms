/**
 * Size Label Tests (Node + workerd)
 */

/**
 * External Dependencies
 */
import { describe, expect, it } from 'vitest';

/**
 * Internal Dependencies
 */
import { formatBytes } from '../../src/shared/format';

describe('formatBytes', () => {
  it('shows bytes under 1 KB, like the entry drawer (a 63 B file never says "1 KB")', () => {
    expect(formatBytes(63)).toBe('63 B');
    expect(formatBytes(1023)).toBe('1023 B');
    expect(formatBytes(1024)).toBe('1 KB');
    expect(formatBytes(8_388_608)).toBe('8 MB');
  });
});
