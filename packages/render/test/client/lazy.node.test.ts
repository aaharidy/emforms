// @vitest-environment jsdom
/**
 * Lazy Checks Tests (jsdom, Node only)
 *
 * Validators, step moves and submit load on the first focus or press; before that every action still works,
 * a second press while loading is dropped, and without the chunk the form falls back to the plain POST.
 */

/**
 * External Dependencies
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * Internal Dependencies
 */
import { renderForm } from '../../src/ssr';
import { kitchenSink } from '../fixtures/kitchen-sink.fixture';
import { survey } from '../fixtures/survey.fixture';
import { control, convReady, key, shell, type } from '../support/dom';

/** Renders a form and starts a fresh copy of the runtime (the chunk is not loaded yet). */
async function coldMount(rev = kitchenSink): Promise<HTMLFormElement> {
  document.body.innerHTML = renderForm(rev, { token: 'tok_ssr', back: '/contact' }).html;
  const { start } = await import('../../src/client');
  start(document);
  return document.querySelector<HTMLFormElement>('form[data-emf]') as HTMLFormElement;
}

/** Fills every required field of page 1. */
function fillPageOne(form: HTMLFormElement): void {
  type(control(form, 'q_name'), 'Sam Rivera');
  type(control(form, 'q_email'), 'sam@example.test');
  control(form, 'q_role', 'dev').click();
}

/** Page wrappers of the form. */
function pages(form: HTMLFormElement): HTMLElement[] {
  return Array.from(form.querySelectorAll<HTMLElement>('[data-emf-page]'));
}

describe('lazy checks', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('{}', { status: 500 })),
    );
  });
  afterEach(() => {
    vi.doUnmock('../../src/client/checks');
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('Next before the chunk is loaded still validates once it arrives', async () => {
    const form = await coldMount();
    form.querySelector<HTMLElement>('[data-emf-next]')?.click();
    await vi.waitFor(() => expect(shell(form, 'q_name').classList.contains('emf-field--error')).toBe(true));
    expect(pages(form)[1]?.hidden).toBe(true);
    // page 1 has several errors: the summary lists them and takes focus
    expect(document.activeElement).toBe(form.querySelector('[data-emf-summary]'));
  });

  it('a field left before the chunk is loaded is still checked', async () => {
    const form = await coldMount();
    const email = control(form, 'q_email');
    type(email, 'not-an-email');
    email.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
    await vi.waitFor(() =>
      expect(shell(form, 'q_email').querySelector('[data-emf-error]')?.textContent).toContain('email address'),
    );
  });

  it('a second Next while the chunk loads is dropped (no skipped page)', async () => {
    const form = await coldMount();
    fillPageOne(form);
    const next = form.querySelector<HTMLElement>('[data-emf-next]') as HTMLElement;
    next.click();
    next.click();
    await vi.waitFor(() => expect(pages(form)[1]?.hidden).toBe(false));
    await new Promise((r) => setTimeout(r, 0));
    expect(shell(form, 'q_rec').classList.contains('emf-field--error')).toBe(false);
    expect(form.querySelector('[data-emf-summary]')?.hasAttribute('hidden')).toBe(true);
  });

  it('the first focus inside a form loads the chunk, so Next then runs at once', async () => {
    let loads = 0;
    vi.doMock('../../src/client/checks', async (original) => {
      loads += 1;
      return original();
    });
    const form = await coldMount();
    control(form, 'q_name').dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
    await vi.waitFor(() => expect(loads).toBe(1));
    await new Promise((r) => setTimeout(r, 0));
    form.querySelector<HTMLElement>('[data-emf-next]')?.click();
    expect(shell(form, 'q_name').classList.contains('emf-field--error')).toBe(true);
    expect(loads).toBe(1);
  });

  it('conversational mode is ready only with the checks, so Enter answers at once', async () => {
    const form = await coldMount(survey);
    await convReady(form);
    key(control(form, 'q_name'), 'Enter');
    expect(shell(form, 'q_name').querySelector('[data-emf-error]')?.textContent).toBe('Enter your answer.');
  });

  it('without the chunk, Next moves on and the last step posts the plain form', async () => {
    vi.doMock('../../src/client/checks', () => {
      throw new Error('offline');
    });
    const post = vi.spyOn(HTMLFormElement.prototype, 'submit').mockImplementation(() => {});
    const form = await coldMount();
    fillPageOne(form);
    form.querySelector<HTMLElement>('[data-emf-next]')?.click();
    await vi.waitFor(() => expect(pages(form)[1]?.hidden).toBe(false));
    form.requestSubmit();
    await vi.waitFor(() => expect(post).toHaveBeenCalledTimes(1));
  });
});
