// @vitest-environment jsdom
/**
 * Classic Mode Runtime Tests (jsdom, Node only)
 */

/**
 * External Dependencies
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * Internal Dependencies
 */
import { getController, start } from '../../src/client';
import { kitchenSink } from '../fixtures/kitchen-sink.fixture';
import { checksReady, control, liveText, mount, shell, type } from '../support/dom';

/** Fills every required field of page 1. */
function fillPageOne(form: HTMLFormElement): void {
  type(control(form, 'q_name'), 'Sam Rivera');
  type(control(form, 'q_email'), 'sam@example.test');
  control(form, 'q_role', 'dev').click();
}

describe('classic runtime', () => {
  // the first focus or press loads the checks chunk; these tests start after that
  beforeAll(checksReady);
  beforeEach(() => {
    window.history.replaceState({}, '', '/?utm_source=newsletter');
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('{}', { status: 500 })),
    );
  });
  afterEach(() => vi.unstubAllGlobals());

  it('boots: JS mode, first page only, logic-hidden fields hidden', () => {
    const form = mount(kitchenSink);
    expect(form.classList.contains('emf-ready')).toBe(true);
    expect(form.noValidate).toBe(true);
    const pages = form.querySelectorAll<HTMLElement>('[data-emf-page]');
    expect(pages[0]?.hidden).toBe(false);
    expect(pages[1]?.hidden).toBe(true);
    expect(shell(form, 'q_why').hidden).toBe(true);
    expect(form.querySelector<HTMLElement>('[data-emf-next]')?.hidden).toBe(false);
    expect(form.querySelector<HTMLElement>('[data-emf-submit]')?.hidden).toBe(true);
    expect(form.querySelector<HTMLElement>('[data-emf-back]')?.hidden).toBe(true);
  });

  it('leaves the Next label node alone on change, so Safari does not drop the click', () => {
    const form = mount(kitchenSink);
    const next = form.querySelector<HTMLElement>('[data-emf-next]') as HTMLElement;
    const label = next.firstChild;
    // WebKit cancels a click whose mousedown node is replaced before mouseup (blur fires `change` in between)
    type(control(form, 'q_name'), 'Sam');
    control(form, 'q_name').dispatchEvent(new Event('change', { bubbles: true }));
    expect(next.firstChild).toBe(label);
  });

  it('fills a query hidden field from the page URL', async () => {
    const form = mount(kitchenSink);
    await vi.waitFor(() => expect(control(form, 'q_src').value).toBe('newsletter'));
  });

  it('Next validates the page, shows errors and focuses the first one', async () => {
    const form = mount(kitchenSink);
    form.querySelector<HTMLElement>('[data-emf-next]')?.click();
    expect(shell(form, 'q_name').classList.contains('emf-field--error')).toBe(true);
    expect(shell(form, 'q_name').querySelector('[data-emf-error]')?.textContent).toBe('Enter your answer.');
    expect(control(form, 'q_name').getAttribute('aria-invalid')).toBe('true');
    expect(shell(form, 'q_role').querySelector('[data-emf-error]')?.textContent).toBe('Choose an answer.');
    expect(shell(form, 'q_phone').classList.contains('emf-field--error')).toBe(false);
    const summary = form.querySelector<HTMLElement>('[data-emf-summary]');
    expect(summary?.hidden).toBe(false);
    expect(summary?.querySelectorAll('a')).toHaveLength(3);
    expect(summary?.textContent).toContain('Your role: Choose an answer.');
    expect(document.activeElement).toBe(summary);
  });

  it('moves to page 2, focuses its title, and Back returns', async () => {
    const form = mount(kitchenSink);
    fillPageOne(form);
    form.querySelector<HTMLElement>('[data-emf-next]')?.click();
    const pages = form.querySelectorAll<HTMLElement>('[data-emf-page]');
    expect(pages[1]?.hidden).toBe(false);
    expect(document.activeElement?.classList.contains('emf-page__title')).toBe(true);
    expect(form.querySelector<HTMLElement>('[data-emf-submit]')?.hidden).toBe(false);
    await liveText(form, 'Page 2 of 2');
    form.querySelector<HTMLElement>('[data-emf-back]')?.click();
    expect(pages[0]?.hidden).toBe(false);
  });

  it('shows a field when its rule holds and hides it again', () => {
    const form = mount(kitchenSink);
    control(form, 'q_rec', 'no').click();
    expect(shell(form, 'q_why').hidden).toBe(false);
    control(form, 'q_rec', 'yes').click();
    expect(shell(form, 'q_why').hidden).toBe(true);
  });

  it('fills recall text live', () => {
    const form = mount(kitchenSink);
    type(control(form, 'q_name'), 'Sam');
    expect(shell(form, 'q_intro').querySelector('[data-emf-recall]')?.textContent).toBe('Sam');
  });

  it('validates on leaving a filled field and clears the error once fixed', () => {
    const form = mount(kitchenSink);
    const email = control(form, 'q_email');
    type(email, 'not-an-email');
    email.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
    expect(shell(form, 'q_email').querySelector('[data-emf-error]')?.textContent).toContain('email address');
    type(email, 'sam@example.test');
    expect(shell(form, 'q_email').classList.contains('emf-field--error')).toBe(false);
  });

  it('does not nag about empty fields on blur', () => {
    const form = mount(kitchenSink);
    control(form, 'q_name').dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
    expect(shell(form, 'q_name').classList.contains('emf-field--error')).toBe(false);
  });

  it('checks choice limits and "Other" text', () => {
    const form = mount(kitchenSink);
    for (const v of ['astro', 'emdash', 'other_cms']) control(form, 'q_tools', v).click();
    control(form, 'q_role', '_other').click();
    form.querySelector<HTMLElement>('[data-emf-next]')?.click();
    expect(shell(form, 'q_tools').querySelector('[data-emf-error]')?.textContent).toBe('Pick no more than 2.');
    expect(shell(form, 'q_role').querySelector('[data-emf-error]')?.textContent).toBe('Type your answer for Other.');
  });

  it('ticks "Other" when its text is typed', () => {
    const form = mount(kitchenSink);
    type(form.querySelector<HTMLInputElement>('[name="_other.q_role"]') as HTMLInputElement, 'Writer');
    expect(control(form, 'q_role', '_other').checked).toBe(true);
  });

  it('updates the character counter', async () => {
    const form = mount(kitchenSink);
    control(form, 'q_rec', 'no').click();
    await vi.waitFor(() => expect(shell(form, 'q_why').querySelector('.emf-count')?.textContent).toBe('0 / 500'));
    type(form.querySelector('textarea') as HTMLTextAreaElement, 'Hello');
    await vi.waitFor(() => expect(shell(form, 'q_why').querySelector('.emf-count')?.textContent).toBe('5 / 500'));
  });

  it('opens the page of the first draft error and focuses the summary', () => {
    const form = mount(kitchenSink, {
      draft: {
        ref: 'd.sig',
        data: {
          values: { q_name: 'Sam', q_email: 'sam@example.test', q_role: 'dev' },
          errors: { q_nps: 'REQUIRED' },
          keptFiles: {},
        },
      },
    });
    const pages = form.querySelectorAll<HTMLElement>('[data-emf-page]');
    expect(pages[1]?.hidden).toBe(false);
    expect(document.activeElement).toBe(form.querySelector('[data-emf-summary]'));
    expect(form.querySelector<HTMLElement>('[data-emf-back]')?.hidden).toBe(false);
  });

  it('summary links focus the field in code and switch pages', () => {
    const form = mount(kitchenSink, {
      draft: { ref: 'd.sig', data: { values: {}, errors: { q_email: 'INVALID_EMAIL' }, keptFiles: {} } },
    });
    const link = form.querySelector<HTMLAnchorElement>('[data-emf-focus="q_email"]') as HTMLAnchorElement;
    const click = new MouseEvent('click', { bubbles: true, cancelable: true });
    link.dispatchEvent(click);
    expect(click.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(control(form, 'q_email'));
  });

  it('exposes a controller for the builder preview', () => {
    const form = mount(kitchenSink, {}, { preview: true });
    const ctl = getController(form);
    ctl?.show('q_nps');
    expect(form.querySelectorAll<HTMLElement>('[data-emf-page]')[1]?.hidden).toBe(false);
    expect(getController(document.createElement('form'))).toBeNull();
  });

  it('leaves a form without a config as plain HTML', () => {
    document.body.innerHTML = '<form data-emf></form>';
    expect(start(document)).toBe(0);
    expect(document.querySelector('form')?.classList.contains('emf-ready')).toBe(false);
  });
});
