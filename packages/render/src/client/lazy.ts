/**
 * Lazy Checks
 *
 * Validation, step moves and submit live in the `checks` chunk. It loads on the first focus or press inside a
 * form (or when first needed), so a page that only shows a form never downloads the validators.
 */

/**
 * Internal Dependencies
 */
import type { FormState } from './types';

/** The checks chunk. */
export type Checks = typeof import('./checks');

/** The chunk once loaded (then every call runs at once, as before the split). */
let loaded: Checks | null = null;

/** Load in flight or done. */
let loading: Promise<Checks> | null = null;

/** Forms with a step or submit waiting for the chunk (a second press while loading is dropped). */
const queued = new WeakSet<FormState>();

/** Loads the checks chunk once; a failed load is tried again on the next call. */
export function loadChecks(): Promise<Checks> {
  loading ??= import('./checks').then(
    (m) => {
      loaded = m;
      return m;
    },
    (err: unknown) => {
      loading = null;
      throw err;
    },
  );
  return loading;
}

/** Starts loading early (first focus or press); errors wait for the real use. */
export function preloadChecks(): void {
  if (!loaded) loadChecks().catch(() => {});
}

/** Runs `fn` now when the chunk is loaded, else once it is; nothing happens when it cannot load. */
export function withChecks(fn: (m: Checks) => void): void {
  if (loaded) fn(loaded);
  else loadChecks().then(fn, () => {});
}

/** Like `withChecks` for a step or submit: one waiting action per form; `fallback` runs when the chunk cannot load. */
export function queueAction(state: FormState, fn: (m: Checks) => void, fallback: () => void): void {
  if (loaded) {
    fn(loaded);
    return;
  }
  if (queued.has(state)) return;
  queued.add(state);
  loadChecks().then(
    (m) => {
      queued.delete(state);
      fn(m);
    },
    () => {
      queued.delete(state);
      fallback();
    },
  );
}
