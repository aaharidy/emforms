/**
 * Query Meter
 *
 * Counts every storage and KV call the plugin makes in one request, for the query-budget tests and logs.
 */

/** Running count of plugin storage + KV calls. */
export interface QueryMeter {
  /** Calls so far. */
  count: number;
}

/** Creates an empty meter. */
export function createMeter(): QueryMeter {
  return { count: 0 };
}

/** Wraps every method of `target` so each call bumps the meter (one call = one DB statement or more). */
export function metered<T extends object>(target: T, meter: QueryMeter | undefined): T {
  if (!meter) return target;
  return new Proxy(target, {
    /** Returns a counting wrapper for function properties. */
    get(obj, prop, receiver) {
      const value = Reflect.get(obj, prop, receiver);
      if (typeof value !== 'function') return value;
      return (...args: unknown[]) => {
        meter.count += 1;
        return (value as (...a: unknown[]) => unknown).apply(obj, args);
      };
    },
  });
}
