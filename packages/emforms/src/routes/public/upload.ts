/**
 * Upload Route
 *
 * Public POST raw bytes (≤ 8 MiB, one file) `?field=<fieldId>` with headers `x-emforms-token` and
 * `x-emforms-filename` (URI-encoded, never in the URL) → `{ uploadId }`.
 */

/**
 * EmDash / Astro Dependencies
 */
import type { PluginRoute, RouteContext } from 'emdash';

/**
 * Internal Dependencies
 */
import { MAX_FILE_BYTES } from '@emforms/schema';
import { InvalidRequestError } from '@/engine/errors';
import { acceptUpload } from '@/engine/upload';
import type { ResolvedEmformsOptions } from '@/options';
import { enginePorts, requestInfo } from '@/plugin/ports';
import { failRoute } from '../errors';

/** Header names (shared with the render lane's client protocol). */
export const UPLOAD_HEADERS = { token: 'x-emforms-token', filename: 'x-emforms-filename' } as const;

/** Decodes the file-name header; "file" when missing or malformed. */
function filenameOf(raw: string | null): string {
  if (!raw) return 'file';
  try {
    return decodeURIComponent(raw).slice(0, 255);
  } catch {
    return 'file';
  }
}

/** Builds the upload route. */
export function uploadRoute(options: ResolvedEmformsOptions, activeIds: string[]): PluginRoute<Uint8Array> {
  /** Stores one file. DB: ≤ 3 warm (revision cached, byte cap, KV record). */
  async function uploadHandler(ctx: RouteContext<Uint8Array>): Promise<{ uploadId: string }> {
    try {
      const fieldId = new URL(ctx.request.url).searchParams.get('field') ?? '';
      if (!/^[a-z][a-z0-9_]{0,30}$/.test(fieldId)) throw new InvalidRequestError('Missing file field');
      const { deps } = await enginePorts(ctx, options, activeIds);
      const input = {
        bytes: ctx.input,
        token: ctx.request.headers.get(UPLOAD_HEADERS.token) ?? '',
        fieldId,
        filename: filenameOf(ctx.request.headers.get(UPLOAD_HEADERS.filename)),
      };
      return await acceptUpload(deps, input, requestInfo(ctx));
    } catch (error) {
      return failRoute(ctx.log, 'upload', error);
    }
  }
  return {
    public: true,
    methods: ['POST'],
    request: {
      body: 'bytes',
      maxBytes: MAX_FILE_BYTES,
      headers: ['content-type', 'origin', UPLOAD_HEADERS.token, UPLOAD_HEADERS.filename],
    },
    handler: uploadHandler,
  };
}
