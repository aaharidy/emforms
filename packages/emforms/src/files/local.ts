/**
 * Local Folder File Store (Node only)
 *
 * `node:fs` is imported lazily so the Workers bundle never loads it. Keep the folder out of git and out of public `uploads`.
 */

/**
 * Internal Dependencies
 */
import type { FileStore } from '@/engine/ports';

/** Keys we write: `emforms/<formId>/<day>/<uploadId>`; nothing else is accepted. */
const KEY = /^emforms\/[A-Za-z0-9_]+\/\d{8}\/[A-Za-z0-9_]+$/;

/** Creates a store in a folder (resolved from the process working directory). */
export async function createLocalStore(dir: string): Promise<FileStore> {
  const fs = await import('node:fs/promises');
  const path = await import('node:path');
  const root = path.resolve(dir);
  /** Maps a key to a path inside the root; throws on anything else. */
  const full = (key: string): string => {
    if (!KEY.test(key)) throw new RangeError('Invalid file key');
    const p = path.resolve(root, key);
    if (!p.startsWith(root + path.sep)) throw new RangeError('Invalid file key');
    return p;
  };
  return {
    driver: 'local',
    /** Writes the file and a `.type` sidecar. */
    async put(key, bytes, contentType) {
      const p = full(key);
      await fs.mkdir(path.dirname(p), { recursive: true });
      await fs.writeFile(p, bytes);
      await fs.writeFile(`${p}.type`, contentType);
    },
    /** Reads the file or null. */
    async get(key) {
      try {
        const p = full(key);
        const bytes = new Uint8Array(await fs.readFile(p));
        const contentType = await fs.readFile(`${p}.type`, 'utf8').catch(() => 'application/octet-stream');
        return { bytes, contentType };
      } catch {
        return null;
      }
    },
    /** Deletes the file and its sidecar. */
    async delete(key) {
      const p = full(key);
      await fs.rm(p, { force: true });
      await fs.rm(`${p}.type`, { force: true });
    },
  };
}
