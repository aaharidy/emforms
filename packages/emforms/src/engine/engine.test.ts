/**
 * Engine Unit Tests: budget/backoff, limiter, accumulator, time buckets, KV keys, counter keys, respond (Node + workerd)
 */

/**
 * External Dependencies
 */
import { describe, expect, it } from 'vitest';

/**
 * Internal Dependencies
 */
import { respondSubmit, withParam } from '@/routes/public/submit-respond';
import { draftKey, rateLimitKey, uploadKey } from '@/storage/kv-keys';
import { newDraftId, newUploadId } from '@/security';
import { statusKey, sumCounters } from './counters';
import { addDeltas, flushDeltas, resetAccumulator } from './events/accumulator';
import { allowHit, callerKey, resetLimiter } from './limits/memory';
import { backoffAfter, createBudget, deliveryPlanFor, retryAfterMs } from './outbox/budget';
import type { CountersRepo } from './ports';
import { dayKey, daysBetween, hourKey, hourStart } from './time';

describe('subrequest budget + backoff', () => {
  it('stops at 40 on Workers Free and 900 on Workers Paid; Node has no cap', () => {
    const b = createBudget('workers-free', 34);
    expect(b.spend(3)).toBe(true);
    expect(b.spend(6)).toBe(false);
    expect(b.used).toBe(37);
    expect(createBudget('workers-paid', 897).spend(4)).toBe(false);
    expect(createBudget('node', 1_000_000).spend(3_000)).toBe(true);
  });

  it('uses the Workers plan only on Workers', () => {
    expect(deliveryPlanFor('free', 'Cloudflare-Workers')).toBe('workers-free');
    expect(deliveryPlanFor('paid', 'Cloudflare-Workers')).toBe('workers-paid');
    expect(deliveryPlanFor('free', 'Node.js/22')).toBe('node');
    expect(deliveryPlanFor('free', undefined)).toBe('node');
  });

  it('backs off 1 min … 24 h, then gives up', () => {
    expect(backoffAfter(1)).toBe(60_000);
    expect(backoffAfter(6)).toBe(86_400_000);
    expect(backoffAfter(7)).toBeNull();
    expect(retryAfterMs('120', 0)).toBe(120_000);
    expect(retryAfterMs(null, 0)).toBe(60_000);
  });
});

describe('in-memory limiter', () => {
  it('allows `limit` hits per window and buckets unknown IPs per form', () => {
    resetLimiter();
    expect(allowHit('k', 2, 1000, 0)).toBe(true);
    expect(allowHit('k', 2, 1000, 1)).toBe(true);
    expect(allowHit('k', 2, 1000, 2)).toBe(false);
    expect(allowHit('k', 2, 1000, 1001)).toBe(true);
    expect(callerKey('events', 'frm_1', null)).toBe('events:form:frm_1');
  });
});

describe('event accumulator', () => {
  it('writes the first beacon, buffers the next ones and flushes them later', async () => {
    resetAccumulator();
    const writes: Array<Record<string, number>> = [];
    const counters = {
      increment: async (_f: string, _d: string, delta: Record<string, number>) => void writes.push(delta),
    } as unknown as CountersRepo;
    expect(addDeltas('frm_1', '20261115', { views: 1 }, 10_000)).toBe(true);
    await flushDeltas(counters, 10_000, { formId: 'frm_1', day: '20261115' });
    expect(addDeltas('frm_1', '20261115', { views: 1 }, 11_000)).toBe(false);
    expect(addDeltas('frm_1', '20261115', { starts: 1 }, 12_000)).toBe(false);
    await flushDeltas(counters, 16_000);
    expect(writes).toEqual([{ views: 1 }, { views: 1, starts: 1 }]);
  });
});

describe('time buckets + KV keys', () => {
  it('puts the time bucket first', () => {
    const t = Date.UTC(2026, 10, 15, 9, 30);
    expect(hourKey(t)).toBe('2026111509');
    expect(dayKey(t)).toBe('20261115');
    expect(hourStart('2026111509')).toBe(Date.UTC(2026, 10, 15, 9));
    expect(rateLimitKey('2026111509', 'frm_1', 'abc')).toBe('rl:2026111509:frm_1:abc');
    const draft = newDraftId(t);
    expect(draftKey(draft)).toBe(`drf:2026111509:${draft}`);
    const upload = newUploadId(t);
    expect(uploadKey(upload)).toBe(`upl:20261115:${upload}`);
    expect(draftKey('nope')).toBeNull();
    expect(daysBetween('20261130', '20261202')).toEqual(['20261130', '20261201', '20261202']);
  });

  it('puts the last millisecond of a year in that year and crosses year ends and leap days', () => {
    expect(dayKey(Date.UTC(2026, 11, 31, 23, 59, 59, 999))).toBe('20261231');
    expect(dayKey(Date.UTC(2027, 0, 1))).toBe('20270101');
    expect(hourKey(Date.UTC(2026, 11, 31, 23, 59))).toBe('2026123123');
    expect(daysBetween('20261230', '20270102')).toEqual(['20261230', '20261231', '20270101', '20270102']);
    expect(daysBetween('20280228', '20280301')).toEqual(['20280228', '20280229', '20280301']);
    expect(daysBetween('20270101', '20261231')).toEqual([]);
  });
});

describe('counters', () => {
  it('maps statuses to tab keys and sums ranges', () => {
    expect(statusKey('spam')).toBe('spam');
    expect(statusKey('read')).toBe('e_read');
    expect(statusKey('over_cap')).toBeNull();
    const totals = sumCounters([
      { formId: 'f', day: '1', views: 4, starts: 3, completes: 1, spam: 0, e_new: 1 },
      { formId: 'f', day: '2', views: 4, starts: 1, completes: 1, spam: 2, e_new: 1 },
    ]);
    // Completion rate = completes ÷ starts (ARCHITECTURE §10.3), not ÷ views.
    expect(totals).toMatchObject({ views: 8, starts: 4, completes: 2, completionRate: 0.5, tabs: { new: 2, spam: 2 } });
    expect(sumCounters([{ formId: 'f', day: '1', views: 5, starts: 0, completes: 0, spam: 0 }]).completionRate).toBe(0);
  });
});

describe('submit responses', () => {
  it('redirects with relative locations only', () => {
    expect(withParam('/contact?x=1#top', 'emf', 'ok', 'frm_1')).toBe('/contact?x=1&emf=ok#emf-frm_1');
    const ok = respondSubmit({
      kind: 'accepted',
      js: false,
      formId: 'frm_1',
      ending: null,
      picked: false,
      redirect: null,
      back: '/c',
      recall: null,
    }) as {
      status: number;
      headers: Array<[string, string]>;
    };
    expect(ok.status).toBe(303);
    expect(ok.headers).toContainEqual(['location', '/c?emf=ok#emf-frm_1']);
    const rejected = respondSubmit({
      kind: 'rejected',
      js: true,
      status: 422,
      code: 'VALIDATION_FAILED',
      errors: [{ fieldId: 'q', code: 'REQUIRED' }],
      formId: 'frm_1',
      draftUrl: null,
      back: '/',
    }) as { status: number };
    expect(rejected.status).toBe(422);
  });

  it('sends a no-JS veto with an ending to that ending, not to a draft', () => {
    const full = respondSubmit({
      kind: 'rejected',
      js: false,
      status: 409,
      code: 'FORM_FULL',
      errors: [],
      formId: 'frm_1',
      draftUrl: null,
      back: '/c',
      ending: 'e_full',
    }) as { status: number; headers: Array<[string, string]> };
    expect(full.status).toBe(303);
    expect(full.headers).toContainEqual(['location', '/c?emf=ok&emf_e=e_full#emf-frm_1']);
  });
});
