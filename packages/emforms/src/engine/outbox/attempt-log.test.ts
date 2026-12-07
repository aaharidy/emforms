/**
 * Outbox Attempt Log
 */

/**
 * External Dependencies
 */
import { describe, expect, it } from 'vitest';

/**
 * Internal Dependencies
 */
import type { OutboxTarget } from '@emforms/schema';
import { ATTEMPT_LOG_MAX, logAttempt } from './deliver';

/** A fresh webhook target. */
function target(): OutboxTarget {
  return { kind: 'webhook', id: 'i_hook', attempt: 0, state: 'pending', deferrals: 0 };
}

describe('logAttempt', () => {
  it('records sent, failed and deferred tries with the code', () => {
    const t = target();
    logAttempt(t, { ok: false, code: 'WEBHOOK_SERVER_ERROR', message: 'x', retry: true }, 0);
    logAttempt(t, { ok: false, code: 'RATE_LIMITED', message: 'x', retry: true, retryAfterMs: 1000 }, 1000);
    logAttempt(t, { ok: true }, 2000);
    expect(t.log).toEqual([
      { at: '1970-01-01T00:00:00.000Z', result: 'failed', code: 'WEBHOOK_SERVER_ERROR' },
      { at: '1970-01-01T00:00:01.000Z', result: 'deferred', code: 'RATE_LIMITED' },
      { at: '1970-01-01T00:00:02.000Z', result: 'sent' },
    ]);
  });

  it('keeps only the last tries', () => {
    const t = target();
    for (let i = 0; i < ATTEMPT_LOG_MAX + 3; i += 1)
      logAttempt(t, { ok: false, code: `E${i}`, message: 'x', retry: true }, i);
    expect(t.log).toHaveLength(ATTEMPT_LOG_MAX);
    expect(t.log?.[0]?.code).toBe('E3');
  });
});
