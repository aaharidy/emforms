// @vitest-environment jsdom
/**
 * JS Submit Tests (jsdom, Node only)
 *
 * Fresh token + random idempotency key (§6.2), JSON body with X-EmDash-Request, errors in place, endings.
 */

/**
 * External Dependencies
 */
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

/**
 * Internal Dependencies
 */
import type { FormRevision } from '@emforms/schema';
import { getClientRegistry } from '../../src/client';
import { renderForm } from '../../src/ssr';
import { checksReady, control, mount, shell, stubFetch, type } from '../support/dom';

/** One-page contact form. */
const contact: FormRevision = {
  schemaVersion: 1,
  formId: 'frm_01contact',
  rev: 2,
  createdAt: '2026-11-15T10:00:00.000Z',
  spam: { turnstile: false, honeypot: true, minFillMs: 2000 },
  definition: {
    fields: [
      { id: 'q_name', type: 'core/short_text', typeVersion: 1, label: 'Name', required: true, settings: {} },
      { id: 'q_email', type: 'core/email', typeVersion: 1, label: 'Email', required: true, settings: {} },
      { id: 'q_nps', type: 'core/nps', typeVersion: 1, label: 'Score', settings: {} },
      { id: 'q_ok', type: 'core/yes_no', typeVersion: 1, label: 'Reply?', settings: {} },
    ],
    logic: [],
    endings: [
      { id: 'e_main', title: 'Thanks, {{answer:q_name}}', body: 'Done.' },
      { id: 'e_alt', title: 'Other ending', body: 'Alt.' },
    ],
    display: {
      mode: 'classic',
      layout: 'inline',
      theme: { id: 'core/base' },
      progress: 'none',
      labels: { submit: 'Send', next: 'Next', back: 'Back' },
    },
  },
};

/** Fills the required fields. */
function fill(form: HTMLFormElement): void {
  type(control(form, 'q_name'), 'Sam Rivera');
  type(control(form, 'q_email'), 'sam@example.test');
  control(form, 'q_nps', '9').click();
  control(form, 'q_ok', 'no').click();
}

/** Submits and waits for the fetch chain. */
async function send(form: HTMLFormElement): Promise<void> {
  form.requestSubmit();
  await vi.waitFor(() => {
    if (form.querySelector('[data-emf-submit]')?.hasAttribute('aria-disabled')) throw new Error('sending');
  });
  await new Promise((r) => setTimeout(r, 0));
}

describe('JS submit', () => {
  // the first focus or press loads the checks chunk; these tests start after that
  beforeAll(checksReady);
  afterEach(() => vi.unstubAllGlobals());

  it('blocks an invalid submit, shows the summary and focuses the first error', async () => {
    const calls = stubFetch(() => [200, {}]);
    const form = mount(contact);
    form.requestSubmit();
    const summary = form.querySelector<HTMLElement>('[data-emf-summary]') as HTMLElement;
    expect(summary.hidden).toBe(false);
    expect(summary.querySelectorAll('a')).toHaveLength(2);
    expect(summary.textContent).toContain('Name: Enter your answer.');
    expect(summary.textContent).toContain('Email: Enter your email address.');
    expect(document.activeElement).toBe(summary);
    expect(calls.filter((c) => c.route === 'submit')).toHaveLength(0);
  });

  it('gets a fresh token on first input, then posts typed JSON answers', async () => {
    const calls = stubFetch((route) => (route === 'token' ? [200, { token: 'tok_fresh' }] : [200, { ok: true }]));
    const form = mount(contact);
    fill(form);
    expect(calls[0]?.route).toBe('token');
    expect(calls[0]?.body).toEqual({ form: 'frm_01contact', rev: 2 });
    await send(form);
    const sub = calls.find((c) => c.route === 'submit');
    expect(sub?.headers['x-emdash-request']).toBe('1');
    expect(sub?.headers['content-type']).toBe('application/json');
    expect(sub?.body).toMatchObject({
      token: 'tok_fresh',
      back: '/contact',
      hp: '',
      lang: 'en',
      answers: { q_name: 'Sam Rivera', q_email: 'sam@example.test', q_nps: 9, q_ok: false },
    });
    expect(String(sub?.body.idemKey)).toMatch(/^[0-9a-f-]{36}$/);
    expect(calls.filter((c) => c.route === 'token')).toHaveLength(1);
  });

  it('shows the ending with recall, focuses it and emits `ending`', async () => {
    stubFetch((route) => (route === 'token' ? [200, { token: 't' }] : [200, { ok: true }]));
    const seen: unknown[] = [];
    getClientRegistry().on('ending', (p) => seen.push(p));
    const form = mount(contact);
    fill(form);
    await send(form);
    expect(form.classList.contains('emf--done')).toBe(true);
    expect(form.querySelector('.emf-ending__title')?.textContent).toBe('Thanks, Sam Rivera');
    expect(document.activeElement?.hasAttribute('data-emf-ending-view')).toBe(true);
    expect(seen.at(-1)).toMatchObject({ form: 'frm_01contact', ending: 'e_main', el: form });
  });

  it('shows the recall fallback for an empty answer and collapses a token without one', async () => {
    const nick: FormRevision = structuredClone(contact);
    nick.definition.fields.push({
      id: 'q_nick',
      type: 'core/short_text',
      typeVersion: 1,
      label: 'Nickname',
      settings: {},
    });
    nick.definition.endings = [
      { id: 'e_main', title: 'Thanks, {{answer:q_nick|friend}}', body: 'Done.' },
      { id: 'e_alt', title: 'Bye, {{answer:q_nick}}!', body: 'Alt.' },
    ];
    stubFetch((route) => (route === 'token' ? [200, { token: 't' }] : [200, { ok: true }]));
    const form = mount(nick);
    fill(form);
    await send(form);
    expect(form.querySelector('.emf-ending__title')?.textContent).toBe('Thanks, friend');
    vi.unstubAllGlobals();
    stubFetch((route) => (route === 'token' ? [200, { token: 't' }] : [200, { ok: true, ending: 'e_alt' }]));
    const second = mount(nick);
    fill(second);
    await send(second);
    expect(second.querySelector('.emf-ending__title')?.textContent).toBe('Bye!');
  });

  it('uses the ending the server picks', async () => {
    stubFetch((route) => (route === 'token' ? [200, { token: 't' }] : [200, { ok: true, ending: 'e_alt' }]));
    const form = mount(contact);
    fill(form);
    await send(form);
    expect(form.querySelector('.emf-ending__title')?.textContent).toBe('Other ending');
  });

  it('shows the ending a rejected reply names (form full), not an error', async () => {
    stubFetch((route) =>
      route === 'token' ? [200, { token: 't' }] : [409, { ok: false, code: 'FORM_FULL', errors: [], ending: 'e_alt' }],
    );
    const form = mount(contact);
    fill(form);
    await send(form);
    expect(form.querySelector('.emf-ending__title')?.textContent).toBe('Other ending');
    expect(form.querySelector<HTMLElement>('[data-emf-summary]')).toBeNull();
  });

  it('replaces the form with the full note when the reject names no ending', async () => {
    stubFetch((route) =>
      route === 'token'
        ? [200, { token: 't' }]
        : [409, { ok: false, code: 'FORM_FULL', errors: [{ fieldId: null, code: 'FORM_FULL' }] }],
    );
    const form = mount(contact);
    fill(form);
    await send(form);
    const note = form.querySelector<HTMLElement>('.emf-unavailable');
    expect(note?.textContent).toBe('This form is full. It isn’t taking more answers.');
    expect(document.activeElement).toBe(note);
    expect(form.querySelector('[data-emf-page]')).toBeNull();
    expect(form.classList.contains('emf--closed')).toBe(true);
  });

  it('shows server errors in place and retries with the same idempotency key', async () => {
    let n = 0;
    const calls = stubFetch((route) => {
      if (route === 'token') return [200, { token: 't' }];
      n += 1;
      return n === 1
        ? [
            422,
            {
              ok: false,
              errors: [
                { fieldId: 'q_email', code: 'INVALID_EMAIL' },
                { fieldId: null, code: 'RATE_LIMITED' },
              ],
            },
          ]
        : [200, { ok: true }];
    });
    const form = mount(contact);
    fill(form);
    await send(form);
    expect(shell(form, 'q_email').querySelector('[data-emf-error]')?.textContent).toContain('email address');
    expect(form.querySelector('[data-emf-summary]')?.textContent).toContain('Too many tries');
    expect(control(form, 'q_name').value).toBe('Sam Rivera');
    await send(form);
    const keys = calls.filter((c) => c.route === 'submit').map((c) => c.body.idemKey);
    expect(keys).toHaveLength(2);
    expect(keys[0]).toBe(keys[1]);
  });

  it('shows a form-level code when the reply has no field errors', async () => {
    stubFetch((route) =>
      route === 'token' ? [200, { token: 't' }] : [429, { ok: false, code: 'RATE_LIMITED', errors: [] }],
    );
    const form = mount(contact);
    fill(form);
    await send(form);
    expect(form.querySelector('[data-emf-summary]')?.textContent).toContain('Too many tries');
  });

  it('follows a same-site redirect from the reply', async () => {
    stubFetch((route) =>
      route === 'token' ? [200, { token: 't' }] : [200, { ok: true, ending: 'e_main', redirect: '/thanks' }],
    );
    const assign = vi.fn();
    vi.stubGlobal('location', { ...window.location, assign });
    const form = mount(contact);
    fill(form);
    await send(form);
    expect(assign).toHaveBeenCalledWith('/thanks');
  });

  it('keeps the answers and says so when the network fails', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new TypeError('Failed to fetch');
      }),
    );
    const form = mount(contact);
    fill(form);
    await send(form);
    expect(form.querySelector('[data-emf-summary]')?.textContent).toContain('Your answers were not sent');
    expect(control(form, 'q_email').value).toBe('sam@example.test');
    expect(form.querySelector('[data-emf-submit]')?.hasAttribute('aria-disabled')).toBe(false);
  });

  it('falls back to the SSR token when the token route fails', async () => {
    const calls = stubFetch((route) => (route === 'token' ? [500, {}] : [200, { ok: true }]));
    const form = mount(contact);
    fill(form);
    await send(form);
    expect(calls.find((c) => c.route === 'submit')?.body.token).toBe('tok_ssr');
  });

  it('lets `submit` listeners add add-on data', async () => {
    const calls = stubFetch((route) => (route === 'token' ? [200, { token: 't' }] : [200, { ok: true }]));
    getClientRegistry().on('submit', (p) => {
      (p as { ext: Record<string, unknown> }).ext.acme = { score: 1 };
    });
    const form = mount(contact);
    fill(form);
    await send(form);
    expect(calls.find((c) => c.route === 'submit')?.body.ext).toEqual({ acme: { score: 1 } });
  });

  it('ignores a second submit while the first is in flight', async () => {
    const calls = stubFetch((route) => (route === 'token' ? [200, { token: 't' }] : [200, { ok: true }]));
    const form = mount(contact);
    fill(form);
    form.requestSubmit();
    form.requestSubmit();
    await vi.waitFor(() => {
      if (!form.classList.contains('emf--done')) throw new Error('not done');
    });
    expect(calls.filter((c) => c.route === 'submit')).toHaveLength(1);
  });

  it('never sends in the builder preview', async () => {
    const calls = stubFetch(() => [200, {}]);
    const form = mount(contact, {}, { preview: true });
    fill(form);
    form.requestSubmit();
    await new Promise((r) => setTimeout(r, 0));
    expect(calls).toHaveLength(0);
    expect(form.querySelector('[data-emf-notice]')?.textContent).toBe('Preview only: nothing was sent.');
  });
});

describe('JS submit when the form changed (FORM_CHANGED)', () => {
  afterEach(() => vi.unstubAllGlobals());

  /** Revision 3: q_nps removed, q_city added, the rest kept. */
  const updated: FormRevision = {
    ...contact,
    rev: 3,
    definition: {
      ...contact.definition,
      fields: [
        ...contact.definition.fields.filter((f) => f.id !== 'q_nps'),
        { id: 'q_city', type: 'core/short_text', typeVersion: 1, label: 'City', settings: {} },
      ],
    },
  };

  it('loads the live form, keeps answers whose field still exists and says the form was updated', async () => {
    const calls = stubFetch((route) => {
      if (route === 'token') return [200, { token: 't' }];
      if (route.startsWith('render')) {
        return [
          200,
          { success: true, data: { html: renderForm(updated, { token: 'tok_live', back: '/contact' }).html } },
        ];
      }
      return [409, { ok: false, code: 'FORM_CHANGED', errors: [{ fieldId: null, code: 'FORM_CHANGED' }] }];
    });
    const old = mount(contact);
    fill(old);
    await send(old);
    await vi.waitFor(() => {
      if (document.querySelector('form[data-emf]') === old) throw new Error('not swapped');
    });
    const form = document.querySelector<HTMLFormElement>('form[data-emf]') as HTMLFormElement;
    expect(calls.some((c) => c.route.startsWith('render?form=frm_01contact'))).toBe(true);
    expect(control(form, 'q_name').value).toBe('Sam Rivera');
    expect(control(form, 'q_email').value).toBe('sam@example.test');
    expect(control(form, 'q_ok', 'no').checked).toBe(true);
    expect(control(form, 'q_city').value).toBe('');
    expect(form.querySelector('[data-emf-summary]')?.textContent).toContain('This form was updated');
    // The next send uses the live revision.
    calls.length = 0;
    await send(form);
    expect(calls.find((c) => c.route === 'token')?.body.rev).toBe(3);
  });
});
