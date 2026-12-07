/**
 * Files Barrel
 *
 * Picks the private store from JSON options: R2 (Workers env via `plugin-cf`) or a local folder (Node).
 * Without one, file fields are disabled. The `media` driver (public URLs) is not wired in v1 wave 1.
 */

/**
 * Internal Dependencies
 */
import type { FileStore } from '@/engine/ports';
import type { FilesOptions } from '@/options';
import { createR2Store, isR2Bucket } from './r2';
import { getWorkerEnv } from './worker-env';

export { fileKey } from './keys';
export { createLocalStore } from './local';
export { createR2Store, isR2Bucket, type R2BucketLike } from './r2';
export { cleanFilename, type SniffResult, sniffFile } from './sniff';
export { getWorkerEnv, setWorkerEnvLoader, type WorkerEnvLoader } from './worker-env';

/** One store per isolate and option set. */
const stores = new Map<string, Promise<FileStore | null>>();

/** Builds the store; null when none is configured or the binding is missing. */
async function build(options: FilesOptions | undefined): Promise<FileStore | null> {
  if (!options) return null;
  if (options.driver === 'local') {
    const { createLocalStore } = await import('./local');
    return createLocalStore(options.dir);
  }
  if (options.driver === 'r2') {
    const env = await getWorkerEnv();
    const bucket = env?.[options.binding];
    return isR2Bucket(bucket) ? createR2Store(bucket) : null;
  }
  return null;
}

/** Returns the private file store (cached per isolate). */
export function getFileStore(options: FilesOptions | undefined): Promise<FileStore | null> {
  const id = JSON.stringify(options ?? null);
  let hit = stores.get(id);
  if (!hit) {
    hit = build(options)
      .catch(() => null)
      .then((store) => {
        // Only a found store is cached, so a late binding is picked up on the next call.
        if (!store) stores.delete(id);
        return store;
      });
    stores.set(id, hit);
  }
  return hit;
}
