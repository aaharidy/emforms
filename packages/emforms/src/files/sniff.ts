/**
 * File Type Check
 *
 * Magic bytes + the field's `accept` list. SVG, HTML, XML and JS are always refused (active types).
 */

/** One known signature. */
interface Signature {
  /** MIME type. */
  type: string;
  /** Leading bytes (null = any byte). */
  magic: Array<number | null>;
  /** Byte offset of the magic. */
  offset?: number;
}

/** Binary types we recognise by magic bytes. */
const SIGNATURES: Signature[] = [
  { type: 'application/pdf', magic: [0x25, 0x50, 0x44, 0x46, 0x2d] },
  { type: 'image/png', magic: [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] },
  { type: 'image/jpeg', magic: [0xff, 0xd8, 0xff] },
  { type: 'image/gif', magic: [0x47, 0x49, 0x46, 0x38] },
  { type: 'image/webp', magic: [0x52, 0x49, 0x46, 0x46, null, null, null, null, 0x57, 0x45, 0x42, 0x50] },
  { type: 'application/zip', magic: [0x50, 0x4b, 0x03, 0x04] },
  { type: 'application/msword', magic: [0xd0, 0xcf, 0x11, 0xe0] },
  { type: 'audio/mpeg', magic: [0x49, 0x44, 0x33] },
  { type: 'video/mp4', magic: [0x66, 0x74, 0x79, 0x70], offset: 4 },
];

/** Text that starts like an active document. */
const ACTIVE_TEXT = /^(?:﻿)?\s*(?:<\?xml|<svg|<!doctype|<html|<script|<head|<body|<iframe|<object)/i;

/** Extensions we never accept. */
const ACTIVE_EXT = /\.(?:svg|svgz|html?|xhtml|xml|js|mjs|cjs|htm|shtml|xsl|php)$/i;

/** Result of the check. */
export type SniffResult = { ok: true; type: string } | { ok: false; code: 'FILE_TYPE_REFUSED' };

/** Matches one signature. */
function matches(bytes: Uint8Array, sig: Signature): boolean {
  const off = sig.offset ?? 0;
  if (bytes.length < off + sig.magic.length) return false;
  return sig.magic.every((b, i) => b === null || bytes[off + i] === b);
}

/** True when the bytes look like printable UTF-8 text. */
function looksLikeText(bytes: Uint8Array): boolean {
  const head = bytes.subarray(0, 512);
  for (const b of head) if (b === 0) return false;
  try {
    new TextDecoder('utf-8', { fatal: true }).decode(head.length === 512 ? head.subarray(0, 508) : head);
    return true;
  } catch {
    return false;
  }
}

/** True when the type or name is in the field's accept list (empty list = any safe type). */
function accepted(accept: string[], type: string, filename: string): boolean {
  if (accept.length === 0) return true;
  const name = filename.toLowerCase();
  return accept.some((a) => {
    const rule = a.trim().toLowerCase();
    if (rule.startsWith('.')) return name.endsWith(rule);
    if (rule.endsWith('/*')) return type.startsWith(rule.slice(0, -1));
    return rule === type;
  });
}

/** Checks a file by magic bytes and the field's accept list. */
export function sniffFile(bytes: Uint8Array, filename: string, accept: string[]): SniffResult {
  if (ACTIVE_EXT.test(filename)) return { ok: false, code: 'FILE_TYPE_REFUSED' };
  const sig = SIGNATURES.find((s) => matches(bytes, s));
  let type: string;
  if (sig) {
    type = sig.type;
  } else if (looksLikeText(bytes)) {
    const text = new TextDecoder().decode(bytes.subarray(0, 512));
    if (ACTIVE_TEXT.test(text)) return { ok: false, code: 'FILE_TYPE_REFUSED' };
    type = filename.toLowerCase().endsWith('.csv') ? 'text/csv' : 'text/plain';
  } else {
    type = 'application/octet-stream';
  }
  if (!accepted(accept, type, filename)) return { ok: false, code: 'FILE_TYPE_REFUSED' };
  return { ok: true, type };
}

/** Safe display name: no path parts, no control characters, ≤ 255 bytes. */
export function cleanFilename(name: string): string {
  const base = name.split(/[/\\]/).pop() ?? 'file';
  let out = '';
  for (const ch of base) {
    const cp = ch.codePointAt(0) ?? 0;
    if (cp >= 32 && cp !== 127) out += ch;
  }
  out = out.trim() || 'file';
  while (new TextEncoder().encode(out).byteLength > 255) out = out.slice(0, -1);
  return out;
}
