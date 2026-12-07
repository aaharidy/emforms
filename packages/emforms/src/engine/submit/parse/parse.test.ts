/**
 * Submit Parser Tests (Node + workerd)
 */

/**
 * External Dependencies
 */
import { describe, expect, it } from 'vitest';

/**
 * Internal Dependencies
 */
import { InvalidRequestError } from '@/engine/errors';
import { parseSubmit, safeBack } from './index';
import { boundaryOf, MultipartError, parseMultipart } from './multipart';

/** Builds a multipart body. */
function body(parts: string[], boundary = 'XyZ'): Uint8Array {
  return new TextEncoder().encode(`${parts.map((p) => `--${boundary}\r\n${p}\r\n`).join('')}--${boundary}--\r\n`);
}

/** One text part. */
const text = (name: string, value: string) => `Content-Disposition: form-data; name="${name}"\r\n\r\n${value}`;

describe('parseMultipart', () => {
  it('reads text and file parts, binary-safe', () => {
    const file =
      'Content-Disposition: form-data; name="q_cv"; filename="cv.pdf"\r\nContent-Type: application/pdf\r\n\r\n%PDF-\r\n--notboundary';
    const { parts } = parseMultipart(body([text('q_name', 'Sam'), file]), 'XyZ');
    expect(parts[0]).toEqual({ kind: 'text', name: 'q_name', value: 'Sam' });
    const f = parts[1];
    expect(f?.kind === 'file' ? new TextDecoder().decode(f.bytes) : '').toBe('%PDF-\r\n--notboundary');
  });

  it('reads 1,000 parts, then keeps only control fields and counts what it dropped', () => {
    const answers = Array.from({ length: 1_005 }, (_v, i) => text(`q_${i}`, 'x'));
    const out = parseMultipart(body([...answers, text('_token', 'tok'), text('_back', '/survey')]), 'XyZ');
    expect(out.parts.filter((p) => p.name.startsWith('q_'))).toHaveLength(1_000);
    expect(out.parts.map((p) => p.name)).toEqual(expect.arrayContaining(['_token', '_back']));
    expect(out.dropped).toBe(5);
  });

  it('drops a file with a bad name (the rest still parses) and refuses broken bodies', () => {
    const slash = body([
      text('q_name', 'Sam'),
      'Content-Disposition: form-data; name="q_cv"; filename="../x.pdf"\r\n\r\nx',
      text('_token', 'tok'),
    ]);
    const out = parseMultipart(slash, 'XyZ');
    expect(out.parts.map((p) => p.name)).toEqual(['q_name', '_token']);
    expect(out.badFiles).toEqual(['q_cv']);
    expect(() => parseMultipart(new TextEncoder().encode('--XyZ\r\nbroken'), 'XyZ')).toThrow(MultipartError);
  });

  it('reads quoted boundaries', () => {
    expect(boundaryOf('multipart/form-data; boundary="a b"')).toBe('a b');
    expect(boundaryOf('multipart/form-data')).toBeNull();
  });
});

describe('parseSubmit', () => {
  it('splits control fields, kept uploads, Other texts and repeated answers', () => {
    const b = body([
      text('_token', 'tok'),
      text('_back', '//evil.example.test'),
      text('_kept.q_cv', 'upl_X'),
      text('_other.q_topic', 'Press'),
      text('q_tags', 'a'),
      text('q_tags', 'b'),
    ]);
    const p = parseSubmit(b, 'multipart/form-data; boundary=XyZ');
    expect(p).toMatchObject({
      js: false,
      token: 'tok',
      back: '/',
      uploads: { q_cv: ['upl_X'] },
      others: { q_topic: 'Press' },
    });
    expect(p.answers.q_tags).toEqual(['a', 'b']);
  });

  it('reads the JS JSON body and refuses unknown types', () => {
    const json = new TextEncoder().encode(JSON.stringify({ token: 't', idemKey: 'k', back: '/x', answers: { q: 1 } }));
    expect(parseSubmit(json, 'application/json')).toMatchObject({
      js: true,
      idemKey: 'k',
      back: '/x',
      answers: { q: 1 },
    });
    expect(() => parseSubmit(json, 'text/plain')).toThrow(InvalidRequestError);
    expect(() => parseSubmit(new TextEncoder().encode('{'), 'application/json')).toThrow(InvalidRequestError);
  });

  it('keeps only same-origin relative back paths', () => {
    expect(safeBack('/contact?x=1')).toBe('/contact?x=1');
    expect(safeBack('https://evil.example.test/')).toBe('/');
    expect(safeBack('/\\evil')).toBe('/');
  });
});
