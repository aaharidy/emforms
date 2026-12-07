/**
 * acceptEvents (ARCHITECTURE §10.1)
 *
 * `sendBeacon` batches: `view`, `start` + add-on events via `events.accept`. No cookies, no ids, no IP stored.
 * An in-memory limiter runs before any write; busy forms are sampled; writes are batched per form-day.
 */

/**
 * Internal Dependencies
 */
import { JSON_FIELD_NAME_PATTERN, MAX_DELTA_KEYS } from '@emforms/schema';
import type { ClientEventItem, EventBatch } from '@emforms/sdk';
import type { EngineDeps, RequestInfo } from '@/engine/deps';
import { allowHit, callerKey, hitsOf } from '@/engine/limits/memory';
import { dayKey, MINUTE_MS } from '@/engine/time';
import { ipHash, verifyToken } from '@/security';
import { addDeltas, flushDeltas } from './accumulator';

export { FLUSH_MS, flushDeltas, resetAccumulator } from './accumulator';

/** Simple bot filter (UA list). */
const BOT_UA = /bot|crawl|spider|slurp|headless|lighthouse|preview|facebookexternalhit|curl|wget|python|go-http/i;

/** Beacons per caller per minute. */
const CALLER_PER_MINUTE = 30;

/** Max events per beacon. */
const MAX_EVENTS = 20;

/** Result of one beacon. */
export interface EventsResult {
  /** Events counted (after sampling). */
  counted: number;
}

/** Parses the beacon text; null when malformed. */
function parse(text: string): { token: string; events: ClientEventItem[] } | null {
  try {
    const data = JSON.parse(text) as { token?: unknown; events?: unknown };
    if (typeof data.token !== 'string' || !Array.isArray(data.events)) return null;
    const events = (data.events as Array<Record<string, unknown>>)
      .slice(0, MAX_EVENTS)
      .filter((e) => e && typeof e.name === 'string' && typeof e.formId === 'string')
      .map((e) => ({
        name: String(e.name).slice(0, 64),
        formId: String(e.formId),
        ...(typeof e.value === 'number' && Number.isFinite(e.value) ? { value: Math.round(e.value) } : {}),
      }));
    return { token: data.token, events };
  } catch {
    return null;
  }
}

/** Keeps only identifier-safe add-on keys, ≤ 30 per form. */
function cleanDeltas(deltas: Record<string, number>): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [k, n] of Object.entries(deltas)) {
    if (Object.keys(out).length >= MAX_DELTA_KEYS) break;
    if (JSON_FIELD_NAME_PATTERN.test(k) && k.length <= 64 && Number.isSafeInteger(n) && n > 0) out[k] = n;
  }
  return out;
}

/** Counts one beacon. DB: 0 when buffered or limited, else 1 (+1 cold key read, +1 cold revision read). */
export async function acceptEvents(deps: EngineDeps, text: string, request: RequestInfo): Promise<EventsResult> {
  if (BOT_UA.test(request.userAgent ?? '')) return { counted: 0 };
  const body = parse(text);
  if (!body) return { counted: 0 };
  const token = await verifyToken(deps.keys, body.token);
  if (!token) return { counted: 0 };
  const now = deps.clock.now();
  const formId = token.formId;
  // The token route signs any form id, so only a real revision may write counters (cached per isolate).
  const revision = await deps.repo.revisions.get(formId, token.rev);
  if (!revision) return { counted: 0 };
  if (!allowHit(callerKey('events', formId, await ipHash(deps.keys, request.ip)), CALLER_PER_MINUTE, MINUTE_MS, now)) {
    return { counted: 0 };
  }
  // Busy form: count 1 in N beacons and scale by N (approximate by design).
  allowHit(`events:form:${formId}`, Number.MAX_SAFE_INTEGER, MINUTE_MS, now);
  const hits = hitsOf(`events:form:${formId}`, MINUTE_MS, now);
  const n = Math.max(1, Math.ceil(hits / deps.config.eventsPerMinute));
  if (n > 1 && hits % n !== 0) return { counted: 0 };
  const events = body.events.filter((e) => e.formId === formId);
  const core: Record<string, number> = {};
  if (events.some((e) => e.name === 'view')) core.views = n;
  if (events.some((e) => e.name === 'start')) core.starts = n;
  const fieldIds = { [formId]: revision.definition.fields.map((f) => f.id) };
  const batch: EventBatch = { events, deltas: {}, fieldIds };
  await deps.hooks.eventsAccept(batch);
  const extra = cleanDeltas(batch.deltas[formId] ?? {});
  for (const k of Object.keys(extra)) extra[k] = (extra[k] ?? 0) * n;
  const delta = { ...extra, ...core };
  if (Object.keys(delta).length === 0) return { counted: 0 };
  const day = dayKey(now);
  if (addDeltas(formId, day, delta, now)) await flushDeltas(deps.repo.counters, now, { formId, day });
  return { counted: events.length };
}
