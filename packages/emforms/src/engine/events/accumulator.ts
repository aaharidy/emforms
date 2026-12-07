/**
 * Event Accumulator (per isolate)
 *
 * Beacons add deltas in memory; one `updateIf` per form-day is written at most every `FLUSH_MS` (or when many are
 * pending). Cuts D1 writes on busy forms. Losing an isolate loses at most a few seconds of approximate view counts.
 */

/**
 * Internal Dependencies
 */
import type { CountersRepo } from '@/engine/ports';

/** Min time between writes of one form-day. */
export const FLUSH_MS = 5_000;

/** Pending events that force a write. */
const FLUSH_COUNT = 50;

/** Pending deltas of one form-day. */
interface Pending {
  /** Form id. */
  formId: string;
  /** Day key. */
  day: string;
  /** Deltas. */
  delta: Record<string, number>;
  /** Events added since the last write. */
  events: number;
  /** Last write (ms). */
  lastFlush: number;
}

/** Pending deltas by `formId:day`. */
const pending = new Map<string, Pending>();

/** Adds deltas; returns true when this form-day should be written now. */
export function addDeltas(formId: string, day: string, delta: Record<string, number>, now: number): boolean {
  const key = `${formId}:${day}`;
  let p = pending.get(key);
  if (!p) {
    p = { formId, day, delta: {}, events: 0, lastFlush: 0 };
    pending.set(key, p);
  }
  for (const [k, n] of Object.entries(delta)) p.delta[k] = (p.delta[k] ?? 0) + n;
  p.events += 1;
  return now - p.lastFlush >= FLUSH_MS || p.events >= FLUSH_COUNT;
}

/** Writes pending deltas (one form-day, or all due ones). DB: 1 per form-day written. */
export async function flushDeltas(
  counters: CountersRepo,
  now: number,
  only?: { formId: string; day: string },
): Promise<number> {
  let writes = 0;
  for (const [key, p] of pending) {
    if (only && key !== `${only.formId}:${only.day}`) continue;
    if (!only && now - p.lastFlush < FLUSH_MS && p.events < FLUSH_COUNT) continue;
    if (p.events === 0) {
      pending.delete(key);
      continue;
    }
    const delta = p.delta;
    p.delta = {};
    p.events = 0;
    p.lastFlush = now;
    await counters.increment(p.formId, p.day, delta);
    writes += 1;
  }
  return writes;
}

/** Drops all pending deltas (tests). */
export function resetAccumulator(): void {
  pending.clear();
}
