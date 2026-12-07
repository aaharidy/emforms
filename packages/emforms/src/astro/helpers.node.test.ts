/**
 * Astro Helper Tests: the /f/ page head
 */

/**
 * External Dependencies
 */
import { afterEach, describe, expect, it } from 'vitest';

/**
 * Internal Dependencies
 */
import { getRegistry, registerRenderChunk } from '@emforms/sdk';
import { pageHead, pageOutcome, renderChunksFor } from './helpers';

describe('renderChunksFor', () => {
  afterEach(() => getRegistry().chunks.clear());

  it('returns the registered chunks the result needs, once each, in needs order', () => {
    registerRenderChunk({ id: 'acme:reach', component: 'Reach' });
    registerRenderChunk({ id: 'acme:saves', component: 'Saves' });
    const ok = {
      ok: true as const,
      html: '',
      needs: ['conversational', 'acme:saves', 'acme:reach', 'acme:saves'],
      noStore: false,
    };
    expect(renderChunksFor(ok).map((c) => c.id)).toEqual(['acme:saves', 'acme:reach']);
  });

  it('returns nothing for a failed render or with no add-on chunks', () => {
    registerRenderChunk({ id: 'acme:reach', component: 'Reach' });
    expect(renderChunksFor({ ok: false, message: 'x' })).toEqual([]);
    expect(renderChunksFor({ ok: true, html: '', needs: ['turnstile'], noStore: false })).toEqual([]);
  });
});

describe('pageOutcome', () => {
  it('names the /f/ form with an h1 of its title; failures and untitled results pass through', () => {
    const html = '<form class="emf" id="emf-frm_1" data-emf><p>q</p></form>';
    const out = pageOutcome({ ok: true, html, needs: [], noStore: false, title: 'Feedback' });
    expect(out.ok && out.html).toContain(
      '<h1 class="emf-heading emf-heading--page" id="emf-frm_1-title">Feedback</h1>',
    );
    const untitled = { ok: true as const, html, needs: [], noStore: false };
    expect(pageOutcome(untitled)).toBe(untitled);
    const failed = { ok: false as const, message: 'x' };
    expect(pageOutcome(failed)).toBe(failed);
  });
});

describe('pageHead', () => {
  it('names the page after the form and the site, in the form language (WCAG 2.4.2, 3.1.1)', () => {
    const ok = { ok: true as const, html: '', needs: [], noStore: false, title: 'Contact', lang: 'en' };
    expect(pageHead(ok, 'Example Site')).toEqual({ title: 'Contact · Example Site', lang: 'en', dir: 'ltr' });
    expect(pageHead({ ...ok, lang: 'ar' }, undefined)).toEqual({ title: 'Contact', lang: 'ar', dir: 'rtl' });
  });

  it('says a returned page has errors', () => {
    const draft = { ok: true as const, html: '', needs: [], noStore: true, title: 'Contact', lang: 'en' };
    expect(pageHead(draft, undefined).title).toBe('Error: Contact');
  });

  it('falls back to the message when the form cannot be shown', () => {
    expect(pageHead({ ok: false, message: 'This form is not available right now.' }, 'Example Site')).toEqual({
      title: 'This form is not available right now. · Example Site',
      lang: 'en',
      dir: 'ltr',
    });
  });
});
