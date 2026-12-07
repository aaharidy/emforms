/**
 * Counters Repository
 *
 * Doc `${formId}:${yyyymmdd}`, flat integer keys. `updateIf` deltas (≤ 30 keys per call); never read-modify-write.
 */

/**
 * EmDash / Astro Dependencies
 */
import type { StorageCollection } from 'emdash';

/**
 * Internal Dependencies
 */
import { type CounterDoc, MAX_DELTA_KEYS, MAX_PAGE_SIZE } from '@emforms/schema';
import type { CountersRepo } from '@/engine/ports';

/** Keys every new day doc starts with (guards need a number, not a missing key). */
export const CORE_COUNTER_KEYS = ['views', 'starts', 'completes', 'spam', 'ub', 'e_new', 'e_read', 'e_spam', 'e_trash'];

/** Delta map EmDash expects. */
type DeltaMap = Record<string, { inc: number } | { dec: number }>;

/** Turns `{ key: n }` into EmDash deltas, dropping zeros. */
function toDelta(delta: Record<string, number>): DeltaMap {
  const out: DeltaMap = {};
  for (const [k, n] of Object.entries(delta)) {
    if (!Number.isSafeInteger(n) || n === 0) continue;
    out[k] = n < 0 ? { dec: -n } : { inc: n };
  }
  return out;
}

/** A fresh day doc with zeros plus the first delta. */
function freshDoc(formId: string, day: string, first: Record<string, number>): CounterDoc {
  const doc: CounterDoc = { formId, day, views: 0, starts: 0, completes: 0, spam: 0 };
  for (const k of CORE_COUNTER_KEYS) doc[k] = 0;
  for (const [k, n] of Object.entries(first)) doc[k] = (Number(doc[k]) || 0) + n;
  return doc;
}

/** Splits a delta into chunks of at most 30 keys. */
function chunks(delta: Record<string, number>): Array<Record<string, number>> {
  const entries = Object.entries(delta).filter(([, n]) => n !== 0);
  const out: Array<Record<string, number>> = [];
  for (let i = 0; i < entries.length; i += MAX_DELTA_KEYS)
    out.push(Object.fromEntries(entries.slice(i, i + MAX_DELTA_KEYS)));
  return out;
}

/** Builds the counters repo. */
export function createCountersRepo(counters: StorageCollection): CountersRepo {
  return {
    /** Adds deltas. DB: 1 per 30 keys (2–3 on the first write of a day). */
    async increment(formId, day, delta) {
      const id = `${formId}:${day}`;
      for (const part of chunks(delta)) {
        const d = toDelta(part);
        if ((await counters.updateIf(id, { where: {}, delta: d })).applied) continue;
        if ((await counters.compareAndSet(id, null, freshDoc(formId, day, part))).applied) continue;
        await counters.updateIf(id, { where: {}, delta: d });
      }
    },
    /** Guarded add (spam cap, upload bytes). DB: 1 (2–3 on the first write of a day, 4–5 for a new add-on key). */
    async incrementIfBelow(formId, day, key, cap, by = 1) {
      if (by > cap) return false;
      const id = `${formId}:${day}`;
      const guarded = { where: { [key]: { lte: cap - by } }, delta: { [key]: { inc: by } } };
      if ((await counters.updateIf(id, guarded)).applied) return true;
      if ((await counters.compareAndSet(id, null, freshDoc(formId, day, { [key]: by }))).applied) return true;
      if ((await counters.updateIf(id, guarded)).applied) return true;
      // A doc written before this key existed: start the key at 0 once, then retry.
      const seeded = await counters.updateIf(id, { where: { [key]: null }, set: { [key]: 0 } });
      return seeded.applied ? (await counters.updateIf(id, guarded)).applied : false;
    },
    /** Reads day docs. DB: 1 per 100 days. */
    async range(formId, days) {
      const out: CounterDoc[] = [];
      for (let i = 0; i < days.length; i += MAX_PAGE_SIZE) {
        const ids = days.slice(i, i + MAX_PAGE_SIZE).map((d) => `${formId}:${d}`);
        const found = await counters.getMany(ids);
        for (const id of ids) {
          const doc = found.get(id);
          if (doc) out.push(doc as CounterDoc);
        }
      }
      return out;
    },
  };
}
