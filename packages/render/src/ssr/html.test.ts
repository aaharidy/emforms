/**
 * Escaping and Placeholder Tests (Node + workerd)
 */

/**
 * External Dependencies
 */
import { describe, expect, it } from 'vitest';

/**
 * Internal Dependencies
 */
import { h, raw } from './html';
import { renderPlaceholder } from './placeholder';

describe('h', () => {
  it('escapes every interpolated value', () => {
    const out = h`<p title="${'" onmouseover="x'}">${'<script>alert(1)</script>'}</p>`.__html;
    expect(out).not.toContain('<script>');
    expect(out).not.toContain('" onmouseover');
    expect(out).toContain('&#60;script&#62;');
  });

  it('keeps Html values and arrays as they are', () => {
    const inner = h`<b>${'x'}</b>`;
    expect(h`<p>${[inner, raw('<i>y</i>')]}</p>`.__html).toBe('<p><b>x</b><i>y</i></p>');
  });

  it('drops null, undefined and false', () => {
    expect(h`<p>${null}${undefined}${false}</p>`.__html).toBe('<p></p>');
  });
});

describe('renderPlaceholder', () => {
  it('renders a data-emf root with an escaped form ref', () => {
    const out = renderPlaceholder({ form: 'con"tact' }).__html;
    expect(out).toContain('data-emf');
    expect(out).toContain('data-form="con&#34;tact"');
    expect(out).toContain('data-mode="classic"');
  });
});
