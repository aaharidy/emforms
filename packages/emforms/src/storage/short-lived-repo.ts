/**
 * Short-lived KV Repository
 *
 * Drafts, pending uploads, rate limits, recent deliveries and core state. No index rows. Counts are approximate (get + set).
 */

/**
 * EmDash / Astro Dependencies
 */
import type { KVAccess } from 'emdash';

/**
 * Internal Dependencies
 */
import type { DraftValue, PendingUploadValue, RateLimitValue, RecentDelivery } from '@emforms/schema';
import type { ShortLivedRepo, Versioned } from '@/engine/ports';
import { HOUR_MS, hourStart, iso } from '@/engine/time';
import { deliveriesKey, draftKey, rateLimitKey, stateKey, uploadKey } from './kv-keys';

/** Recent deliveries kept per form. */
const RECENT_DELIVERIES = 5;

/** Rate-limit buckets live 2 h after their hour starts. */
const RATE_LIMIT_LIFE_MS = 2 * HOUR_MS;

/** Builds the KV repo; memoises reads of this request so a follow-up write needs no second read. */
export function createShortLivedRepo(kv: KVAccess): ShortLivedRepo {
  const uploads = new Map<string, Versioned<PendingUploadValue>>();
  const limits = new Map<string, RateLimitValue>();

  /** Reads a rate-limit bucket once per request. DB: 0–1. */
  async function bucket(key: string, hour: string): Promise<RateLimitValue> {
    const known = limits.get(key);
    if (known) return known;
    const stored = await kv.get<RateLimitValue>(key);
    const value = stored ?? { count: 0, drafts: 0, expiresAt: iso(hourStart(hour) + RATE_LIMIT_LIFE_MS) };
    limits.set(key, value);
    return value;
  }

  return {
    /** Writes a draft. DB: 1. */
    async putDraft(draftId, value) {
      const key = draftKey(draftId);
      if (key) await kv.set(key, value);
    },
    /** Reads a draft. DB: 1. */
    async getDraft(draftId) {
      const key = draftKey(draftId);
      return key ? kv.get<DraftValue>(key) : null;
    },
    /** Deletes a draft. DB: 1. */
    async deleteDraft(draftId) {
      const key = draftKey(draftId);
      if (key) await kv.delete(key);
    },
    /** Writes a pending upload. DB: 1. */
    async putUpload(uploadId, value) {
      const key = uploadKey(uploadId);
      if (key) await kv.set(key, value);
    },
    /** Reads a pending upload with its revision. DB: 1. */
    async getUpload(uploadId) {
      const key = uploadKey(uploadId);
      const hit = key ? await kv.getVersioned<PendingUploadValue>(key) : null;
      if (!hit) return null;
      const v = { doc: hit.value, revision: hit.revision };
      uploads.set(uploadId, v);
      return v;
    },
    /** Claims an upload for an entry. DB: 1 after `getUpload` in this request. */
    async claimUpload(uploadId, entryId, expectedRevision) {
      const key = uploadKey(uploadId);
      const current = uploads.get(uploadId);
      if (!key || !current || current.revision !== expectedRevision) return false;
      const res = await kv.compareAndSet(key, expectedRevision, { ...current.doc, claimedBy: entryId });
      return res.applied;
    },
    /** Deletes a pending upload key. DB: 1. */
    async deleteUpload(uploadId) {
      const key = uploadKey(uploadId);
      if (key) await kv.delete(key);
    },
    /** Counts one submit. DB: 2 (get + set). */
    async hit(formId, ipHash, hour) {
      const key = rateLimitKey(hour, formId, ipHash);
      const value = await bucket(key, hour);
      value.count += 1;
      await kv.set(key, value);
      return value.count;
    },
    /** Counts one draft. DB: 1 after `hit` in this request, else 2. */
    async hitDraft(formId, ipHash, hour) {
      const key = rateLimitKey(hour, formId, ipHash);
      const value = await bucket(key, hour);
      value.drafts += 1;
      await kv.set(key, value);
      return value.drafts;
    },
    /** Lists one bucket. DB: 1 (scans the options table; call rarely). */
    async listBucket<T>(prefix: 'rl:' | 'drf:' | 'upl:', bucketId: string) {
      const rows = await kv.list(`${prefix}${bucketId}:`);
      return rows.map((r) => ({ key: r.key, value: r.value as T }));
    },
    /** Deletes a raw key. DB: 1. */
    async deleteKey(key) {
      await kv.delete(key);
    },
    /** Prepends a delivery result. DB: 2 (approximate under races). */
    async pushDelivery(formId, item) {
      const key = deliveriesKey(formId);
      const list = (await kv.get<RecentDelivery[]>(key)) ?? [];
      await kv.set(key, [item, ...list].slice(0, RECENT_DELIVERIES));
    },
    /** Reads recent deliveries. DB: 1. */
    async recentDeliveries(formId) {
      return (await kv.get<RecentDelivery[]>(deliveriesKey(formId))) ?? [];
    },
    /** Reads core state. DB: 1. */
    async getState<T>(name: string) {
      return kv.get<T>(stateKey(name));
    },
    /** Writes core state. DB: 1. */
    async setState(name, value) {
      await kv.set(stateKey(name), value);
    },
  };
}
