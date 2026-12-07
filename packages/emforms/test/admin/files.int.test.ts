/**
 * Admin File Download Route (integration, Node: real EmDash runtime on SQLite, local file store)
 *
 * A file arrives through the real public `upload` + `submit` routes, then `entries/file` sends it back.
 */

/**
 * External Dependencies
 */
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';

/**
 * Internal Dependencies
 */
import { resetLimiter } from '@/engine/limits/memory';
import { fileInput } from '@/routes/admin/entries/inputs';
import { contentDisposition } from '@/routes/admin/entries/routes/file';
import { safeContentType } from '@/routes/admin/entries/service';
import type { EntryDetail, EntryListResponse } from '@/routes/admin/types';
import { PDF_BYTES, seedContact, tokenAged } from '../fixtures';
import { bootSite, type TestSite } from '../harness';
import { callAdmin } from './admin-routes.fixture';

/** Raw plugin response after the harness's JSON hop (bytes become an index → byte object). */
interface RawResponse {
  status: number;
  headers: Array<[string, string]>;
  body: { kind: 'bytes'; value: Record<string, number> };
}

let site: TestSite;
let entryId: string;
let fileKey: string;

beforeAll(async () => {
  site = await bootSite({ files: { driver: 'local', dir: mkdtempSync(join(tmpdir(), 'emforms-dl-')) } });
  const formId = await site.run((deps) => seedContact(deps));
  const token = await site.run((deps) => tokenAged(deps, formId, 10_000));
  const up = await site.call('upload?field=q_cv', {
    method: 'POST',
    headers: {
      'content-type': 'application/octet-stream',
      'x-emforms-token': token,
      'x-emforms-filename': encodeURIComponent('Lena CV é.pdf'),
    },
    body: PDF_BYTES,
  });
  const { data } = (await up.json()) as { data: { uploadId: string } };
  const sub = await site.call('submit', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      token,
      idemKey: 'idem-download-0123456789',
      answers: { q_name: 'Lena Example', q_email: 'lena@example.test', q_topic: 'help', q_cv: [data.uploadId] },
    }),
    settle: true,
  });
  expect(sub.status).toBe(200);
  const page = await callAdmin<EntryListResponse>(site, 'entries/list', { formId, folder: 'inbox', limit: 10 });
  entryId = page.items[0]?.id ?? '';
  const detail = await callAdmin<EntryDetail>(site, 'entries/get', { id: entryId });
  fileKey = detail.entry.files[0]?.key ?? '';
});

afterEach(() => resetLimiter());

describe('entries/file', () => {
  it('sends the stored bytes as an attachment that is never cached or sniffed', async () => {
    const res = await callAdmin<RawResponse>(site, 'entries/file', { id: entryId, key: fileKey });
    const headers = new Map(res.headers.map(([k, v]) => [k.toLowerCase(), v]));
    expect(res.status).toBe(200);
    expect(Object.values(res.body.value)).toEqual(Array.from(PDF_BYTES));
    expect(headers.get('content-type')).toBe('application/pdf');
    expect(headers.get('content-disposition')).toBe(
      `attachment; filename="Lena CV _.pdf"; filename*=UTF-8''${encodeURIComponent('Lena CV é.pdf')}`,
    );
    expect(headers.get('cache-control')).toBe('private, no-store');
    expect(headers.get('x-content-type-options')).toBe('nosniff');
  });

  it('answers 404 for a key that is not on the entry, so no other file is readable', async () => {
    await expect(
      callAdmin(site, 'entries/file', { id: entryId, key: `${fileKey.split('/').slice(0, -1).join('/')}/other.pdf` }),
    ).rejects.toMatchObject({ status: 404, code: 'NOT_FOUND' });
  });

  it('answers 404 for a missing entry', async () => {
    await expect(callAdmin(site, 'entries/file', { id: 'ent_0000000000000000', key: fileKey })).rejects.toMatchObject({
      status: 404,
    });
  });

  it('refuses users below the entries role', async () => {
    await expect(callAdmin(site, 'entries/file', { id: entryId, key: fileKey }, 10)).rejects.toMatchObject({
      status: 403,
    });
  });
});

describe('download helpers', () => {
  it('validates the input (EmDash runs it before the handler)', () => {
    expect(fileInput.safeParse({ id: 'nope', key: 'k' }).success).toBe(false);
    expect(fileInput.safeParse({ id: 'ent_0000000000000000', key: '' }).success).toBe(false);
    expect(fileInput.safeParse({ id: 'ent_0000000000000000', key: 'emforms/a.pdf' }).success).toBe(true);
  });

  it('never sends a type a browser could run', () => {
    expect(safeContentType('text/html')).toBe('application/octet-stream');
    expect(safeContentType('image/svg+xml')).toBe('application/octet-stream');
    expect(safeContentType('')).toBe('application/octet-stream');
    expect(safeContentType('image/png')).toBe('image/png');
  });

  it('keeps quotes and line breaks out of the header', () => {
    expect(contentDisposition('a"b\r\n.pdf')).toMatch(/^attachment; filename="a_b__\.pdf"; filename\*=UTF-8''/);
  });
});
