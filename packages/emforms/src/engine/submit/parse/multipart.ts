/**
 * Multipart Parser (D33)
 *
 * Our own `multipart/form-data` parser over the raw body. Up to 1,000 parts are read; past that only control fields
 * (`_token`, `_back`...) are kept and the rest are counted as dropped. A file whose name EmDash would refuse (over
 * 255 bytes, control characters, path separators) is dropped by itself. Callers turn both into a saved draft.
 */

/**
 * Internal Dependencies
 */
import { MAX_FILENAME_BYTES, MAX_MULTIPART_PARTS } from '@emforms/schema';

/** One parsed part. */
export type Part =
  | {
      /** Text part. */
      kind: 'text';
      /** Field name. */
      name: string;
      /** Value. */
      value: string;
    }
  | {
      /** File part. */
      kind: 'file';
      /** Field name. */
      name: string;
      /** Original file name as sent (cleaned later). */
      filename: string;
      /** Declared type (not trusted). */
      contentType: string;
      /** Bytes. */
      bytes: Uint8Array;
    };

/** Why parsing failed (a body no browser sends). */
export class MultipartError extends Error {}

/** Parsed parts plus what was left out. */
export interface PartList {
  /** Parts read. */
  parts: Part[];
  /** Answer parts past the part cap (not read). */
  dropped: number;
  /** Field names of files dropped for a bad file name. */
  badFiles: string[];
}

/** Control fields kept past the part cap, at most this many. */
const MAX_CONTROL_EXTRA = 50;

/** True for control fields the submit needs whatever the answer count (token, back, draft, kept files...). */
function isControl(name: string): boolean {
  return name.startsWith('_') || name === 'cf-turnstile-response';
}

/** Tracks the part cap: answers up to the cap, then control fields only. */
function counter(): { take(name: string): boolean; out: PartList } {
  const out: PartList = { parts: [], dropped: 0, badFiles: [] };
  let extra = 0;
  return {
    out,
    /** True when this part may be kept. */
    take(name) {
      if (out.parts.length < MAX_MULTIPART_PARTS) return true;
      if (isControl(name) && extra < MAX_CONTROL_EXTRA) {
        extra += 1;
        return true;
      }
      out.dropped += 1;
      return false;
    },
  };
}

/** Shared decoders. */
const UTF8 = new TextDecoder('utf-8', { fatal: false });
const ENC = new TextEncoder();

/** Max header block per part. */
const MAX_HEADER_BYTES = 8 * 1024;

/** Reads the boundary from a content-type header. */
export function boundaryOf(contentType: string): string | null {
  const m = /;\s*boundary=(?:"([^"]{1,70})"|([^;\s]{1,70}))/i.exec(contentType);
  return m ? (m[1] ?? m[2] ?? null) : null;
}

/** Finds `needle` in `hay` from `from` (Boyer–Moore–Horspool, keeps CPU low on big files); -1 when absent. */
function indexOf(hay: Uint8Array, needle: Uint8Array, from: number): number {
  const m = needle.length;
  const skip = new Uint32Array(256).fill(m);
  for (let i = 0; i < m - 1; i++) skip[needle[i] as number] = m - 1 - i;
  let i = from;
  while (i <= hay.length - m) {
    let j = m - 1;
    while (j >= 0 && hay[i + j] === needle[j]) j--;
    if (j < 0) return i;
    i += skip[hay[i + m - 1] as number] as number;
  }
  return -1;
}

/** Parses one `Content-Disposition` header value. */
function disposition(value: string): { name: string | null; filename: string | null } {
  const name = /;\s*name="([^"]*)"/i.exec(value)?.[1] ?? /;\s*name=([^;\s]+)/i.exec(value)?.[1] ?? null;
  const star = /;\s*filename\*=UTF-8''([^;\s]+)/i.exec(value)?.[1];
  let filename = /;\s*filename="([^"]*)"/i.exec(value)?.[1] ?? /;\s*filename=([^;\s]+)/i.exec(value)?.[1] ?? null;
  if (star) {
    try {
      filename = decodeURIComponent(star);
    } catch {
      // Undecodable: marked bad (a control character), so only this file is dropped.
      filename = '\u0000';
    }
  }
  return { name, filename };
}

/** True for a file name EmDash would accept (≤ 255 bytes, no control characters or path separators). */
function filenameOk(name: string): boolean {
  if (ENC.encode(name).byteLength > MAX_FILENAME_BYTES || /[/\\]/.test(name)) return false;
  for (const ch of name) {
    const cp = ch.codePointAt(0) ?? 0;
    if (cp < 32 || cp === 127) return false;
  }
  return true;
}

/** Parses the headers of one part. */
function headersOf(block: string): Map<string, string> {
  const out = new Map<string, string>();
  for (const line of block.split('\r\n')) {
    const i = line.indexOf(':');
    if (i > 0) out.set(line.slice(0, i).trim().toLowerCase(), line.slice(i + 1).trim());
  }
  return out;
}

/** Parses a raw multipart body. Throws `MultipartError` only on a malformed body; over-limit parts are counted. */
export function parseMultipart(body: Uint8Array, boundary: string): PartList {
  const delim = ENC.encode(`--${boundary}`);
  const sep = ENC.encode(`\r\n--${boundary}`);
  const crlf2 = ENC.encode('\r\n\r\n');
  let pos = indexOf(body, delim, 0);
  if (pos < 0) throw new MultipartError('no boundary');
  pos += delim.length;
  const { take, out } = counter();
  while (true) {
    // "--" after a delimiter ends the body.
    if (body[pos] === 0x2d && body[pos + 1] === 0x2d) return out;
    if (body[pos] !== 0x0d || body[pos + 1] !== 0x0a) throw new MultipartError('bad delimiter');
    pos += 2;
    const headEnd = indexOf(body, crlf2, pos);
    if (headEnd < 0 || headEnd - pos > MAX_HEADER_BYTES) throw new MultipartError('bad headers');
    const headers = headersOf(UTF8.decode(body.subarray(pos, headEnd)));
    const start = headEnd + 4;
    const end = indexOf(body, sep, start);
    if (end < 0) throw new MultipartError('unterminated part');
    const { name, filename } = disposition(headers.get('content-disposition') ?? '');
    if (name === null) throw new MultipartError('part without name');
    const bytes = body.subarray(start, end);
    pos = end + sep.length;
    if (filename !== null && !filenameOk(filename)) {
      out.badFiles.push(name);
      continue;
    }
    if (!take(name)) continue;
    if (filename !== null) {
      out.parts.push({
        kind: 'file',
        name,
        filename,
        contentType: headers.get('content-type') ?? 'application/octet-stream',
        bytes,
      });
    } else {
      out.parts.push({ kind: 'text', name, value: UTF8.decode(bytes) });
    }
  }
}

/** Parses an `application/x-www-form-urlencoded` body into text parts (same part cap). */
export function parseUrlEncoded(body: Uint8Array): PartList {
  const { take, out } = counter();
  for (const [name, value] of new URLSearchParams(UTF8.decode(body))) {
    if (take(name)) out.parts.push({ kind: 'text', name, value });
  }
  return out;
}
