/**
 * Admin API Client
 *
 * The only place admin code talks to the server (split by area; this barrel keeps `@/admin/lib/api` imports).
 */

/**
 * Internal Dependencies
 */
import type { SystemStatus } from '@/routes/admin/system/status';
import { get } from './client';

export { ApiError, type ApiPathError, BASE, get, isForbidden, post, postBlob } from './client';
export * from './entries';
export * from './forms';
export * from './system';

/** Reads plugin status (version, add-ons, file store). */
export function getStatus(): Promise<SystemStatus> {
  return get<SystemStatus>('system/status');
}
