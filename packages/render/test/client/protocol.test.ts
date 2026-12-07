/**
 * Route Reply Tests
 *
 * EmDash wraps JSON route replies in `{ success, data }`; the client must read through it.
 */

/**
 * External Dependencies
 */
import { describe, expect, it } from 'vitest';

/**
 * Internal Dependencies
 */
import { unwrapReply } from '../../src/shared/protocol';

describe('unwrapReply', () => {
  it('reads data out of the EmDash envelope', () => {
    expect(unwrapReply<{ uploadId: string }>({ success: true, data: { uploadId: 'upl_1' } })).toEqual({
      uploadId: 'upl_1',
    });
  });

  it('passes plain bodies through', () => {
    expect(unwrapReply<{ ok: boolean }>({ ok: true })).toEqual({ ok: true });
  });

  it('keeps error envelopes without data', () => {
    const body = { success: false, error: { code: 'X' } };
    expect(unwrapReply(body)).toEqual(body);
  });

  it('returns null for empty bodies', () => {
    expect(unwrapReply(null)).toBeNull();
    expect(unwrapReply({ success: true, data: null })).toBeNull();
  });
});
