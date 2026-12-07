/**
 * Worker Env Loader
 *
 * The Workers-only entry (`plugin-cf`) sets a loader with the literal `import("cloudflare:workers")` (D36).
 * Shared code asks for the env through here and gets null on Node.
 */

/** Loads the Worker env bindings. */
export type WorkerEnvLoader = () => Promise<Record<string, unknown>>;

/** Loader slot on globalThis, so every module copy sees the same loader. */
function slot(): { loader?: WorkerEnvLoader } {
  const g = globalThis as unknown as Record<symbol, { loader?: WorkerEnvLoader } | undefined>;
  const key = Symbol.for('emforms.workerEnv.v1');
  let value = g[key];
  if (!value) {
    value = {};
    g[key] = value;
  }
  return value;
}

/** Sets the loader (Workers entry only). */
export function setWorkerEnvLoader(loader: WorkerEnvLoader): void {
  slot().loader = loader;
}

/** Returns the Worker env, or null on Node / when no loader is set. */
export async function getWorkerEnv(): Promise<Record<string, unknown> | null> {
  const loader = slot().loader;
  if (!loader) return null;
  try {
    return await loader();
  } catch {
    return null;
  }
}
