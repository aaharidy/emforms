/**
 * KV Key Builders
 *
 * Time bucket first (`rl:<hour>:…`, `drf:<hour>:…`, `upl:<day>:…`), so sweeps list only expired buckets.
 */

/**
 * Internal Dependencies
 */
import { KV_PREFIX } from '@emforms/schema';
import { dayKey, hourKey } from '@/engine/time';
import { idTime } from '@/security';

/** Rate-limit bucket key. */
export function rateLimitKey(hour: string, formId: string, ipHash: string): string {
  return `${KV_PREFIX.rateLimit}${hour}:${formId}:${ipHash}`;
}

/** Draft key; null when the id carries no time. */
export function draftKey(draftId: string): string | null {
  const t = idTime(draftId);
  return t === null ? null : `${KV_PREFIX.draft}${hourKey(t)}:${draftId}`;
}

/** Pending upload key; null when the id carries no time. */
export function uploadKey(uploadId: string): string | null {
  const t = idTime(uploadId);
  return t === null ? null : `${KV_PREFIX.upload}${dayKey(t)}:${uploadId}`;
}

/** Recent deliveries key of a form. */
export function deliveriesKey(formId: string): string {
  return `${KV_PREFIX.recentDeliveries}${formId}`;
}

/** Slug map key. */
export function slugKey(slug: string): string {
  return `${KV_PREFIX.slug}${slug}`;
}

/** Core state key. */
export function stateKey(name: string): string {
  return `${KV_PREFIX.state}${name}`;
}
