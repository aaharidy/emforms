// @vitest-environment jsdom
/**
 * Add-on Session Tests (jsdom, Node only)
 *
 * `emforms.session(form)`: path answers, the fresh token, the idempotency key the submit sends; `ready` / `step`
 * payloads carry the form element and the shown question ids (Pro partials and reach events use them).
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
import { checksReady, control, mount, stubFetch, type } from '../support/dom';

/** Three questions; `q_why` shows only when `q_ok` is yes. */
const survey: FormRevision = {
  schemaVersion: 1,
  formId: 'frm_01session',
  rev: 1,
  createdAt: '2026-11-15T10:00:00.000Z',
  spam: { turnstile: false, honeypot: true, minFillMs: 0 },
  definition: {
    fields: [
      { id: 'q_name', type: 'core/short_text', typeVersion: 1, label: 'Name', required: true, settings: {} },
      { id: 'q_ok', type: 'core/yes_no', typeVersion: 1, label: 'Happy?', settings: {} },
      { id: 'q_why', type: 'core/long_text', typeVersion: 1, label: 'Why?', hiddenByDefault: true, settings: {} },
    ],
    logic: [
      { id: 'r_why', when: { op: 'eq', left: { field: 'q_ok' }, right: { value: true } }, then: [{ show: 'q_why' }] },
    ],
    endings: [{ id: 'e_main', title: 'Thanks', body: 'Done.' }],
    display: {
      mode: 'classic',
      layout: 'inline',
      theme: { id: 'core/base' },
      progress: 'none',
      labels: { submit: 'Send', next: 'Next', back: 'Back' },
    },
  },
};

describe('emforms.session', () => {
  beforeAll(checksReady);
  afterEach(() => vi.unstubAllGlobals());

  it('returns path answers only (logic-hidden questions left out)', () => {
    const form = mount(survey);
    type(control(form, 'q_name'), 'Sam Rivera');
    control(form, 'q_ok', 'no').click();
    const s = getClientRegistry().session(form);
    expect(s?.answers()).toEqual({ q_name: 'Sam Rivera', q_ok: false });
  });

  it('shares the idempotency key with the submit and fetches the token once', async () => {
    const calls = stubFetch((route) => (route === 'token' ? [200, { token: 'fresh' }] : [200, { ok: true }]));
    const form = mount(survey);
    const s = getClientRegistry().session(form);
    const key = s?.idemKey();
    expect(key).toMatch(/^[0-9a-f-]{36}$/);
    expect(s?.idemKey()).toBe(key);
    expect(await s?.token()).toBe('fresh');
    type(control(form, 'q_name'), 'Sam Rivera');
    form.requestSubmit();
    await vi.waitFor(() => expect(calls.some((c) => c.route === 'submit')).toBe(true));
    expect(calls.find((c) => c.route === 'submit')?.body.idemKey).toBe(key);
    expect(calls.filter((c) => c.route === 'token')).toHaveLength(1);
  });

  it('is null in the builder preview and for an element that is not a started form', () => {
    const form = mount(survey, {}, { preview: true });
    expect(getClientRegistry().session(form)).toBeNull();
    expect(getClientRegistry().session(document.body)).toBeNull();
  });

  it('emits `ready` with the element, the paged flag and the shown questions', () => {
    const seen: unknown[] = [];
    getClientRegistry().on('ready', (p) => seen.push(p));
    const form = mount(survey);
    expect(seen.at(-1)).toMatchObject({ form: 'frm_01session', el: form, paged: false, fields: ['q_name', 'q_ok'] });
  });

  it('emits `step` with the shown questions of the new step (conversational)', async () => {
    const seen: Array<{ fields?: string[]; el?: unknown }> = [];
    getClientRegistry().on('step', (p) => seen.push(p as { fields?: string[] }));
    const form = mount(survey, { mode: 'conversational' });
    type(control(form, 'q_name'), 'Sam Rivera');
    form.requestSubmit();
    await vi.waitFor(() => expect(seen.at(-1)?.fields).toEqual(['q_ok']));
    expect(seen.at(-1)?.el).toBe(form);
  });
});
