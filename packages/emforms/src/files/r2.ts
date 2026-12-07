/**
 * R2 File Store (Workers)
 *
 * The bucket comes from the Worker env, loaded only through the `plugin-cf` entry (D36).
 */

/**
 * Internal Dependencies
 */
import type { FileStore } from '@/engine/ports';

/** Minimal R2 bucket shape we use. */
export interface R2BucketLike {
  /** Writes an object. */
  put(key: string, value: Uint8Array, options?: { httpMetadata?: { contentType?: string } }): Promise<unknown>;
  /** Reads an object. */
  get(key: string): Promise<{ arrayBuffer(): Promise<ArrayBuffer>; httpMetadata?: { contentType?: string } } | null>;
  /** Deletes an object. */
  delete(key: string): Promise<void>;
}

/** True when a value looks like an R2 bucket binding. */
export function isR2Bucket(value: unknown): value is R2BucketLike {
  const v = value as Partial<R2BucketLike> | null;
  return typeof v?.put === 'function' && typeof v.get === 'function' && typeof v.delete === 'function';
}

/** Wraps an R2 bucket as a FileStore. */
export function createR2Store(bucket: R2BucketLike): FileStore {
  return {
    driver: 'r2',
    /** Writes one object with its type. */
    async put(key, bytes, contentType) {
      await bucket.put(key, bytes, { httpMetadata: { contentType } });
    },
    /** Reads one object or null. */
    async get(key) {
      const obj = await bucket.get(key);
      if (!obj) return null;
      return {
        bytes: new Uint8Array(await obj.arrayBuffer()),
        contentType: obj.httpMetadata?.contentType ?? 'application/octet-stream',
      };
    },
    /** Deletes one object. */
    async delete(key) {
      await bucket.delete(key);
    },
  };
}
