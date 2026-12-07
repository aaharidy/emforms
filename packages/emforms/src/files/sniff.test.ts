/**
 * File Sniff Tests (Node + workerd)
 */

/**
 * External Dependencies
 */
import { describe, expect, it } from 'vitest';

/**
 * Internal Dependencies
 */
import { cleanFilename, sniffFile } from './sniff';

/** Bytes of text. */
const t = (s: string) => new TextEncoder().encode(s);

describe('sniffFile', () => {
  it('detects types by magic bytes, not by name', () => {
    expect(sniffFile(t('%PDF-1.7'), 'cv.pdf', ['.pdf'])).toEqual({ ok: true, type: 'application/pdf' });
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    expect(sniffFile(png, 'a.png', [])).toEqual({ ok: true, type: 'image/png' });
  });

  it('always refuses active types', () => {
    expect(sniffFile(t('<svg xmlns="x"/>'), 'cv.pdf', []).ok).toBe(false);
    expect(sniffFile(t('  <!DOCTYPE html><html>'), 'x.txt', []).ok).toBe(false);
    expect(sniffFile(t('hello'), 'x.svg', []).ok).toBe(false);
  });

  it('applies the accept list', () => {
    expect(sniffFile(t('%PDF-1.7'), 'cv.pdf', ['image/*']).ok).toBe(false);
  });
});

describe('cleanFilename', () => {
  it('drops paths and control characters', () => {
    expect(cleanFilename(`C:\\x\\my${String.fromCharCode(7)}cv.pdf`)).toBe('mycv.pdf');
    expect(cleanFilename('')).toBe('file');
  });
});
