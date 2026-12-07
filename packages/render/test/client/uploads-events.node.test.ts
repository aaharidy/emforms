// @vitest-environment jsdom
/**
 * Uploads and Beacon Tests (jsdom, Node only)
 */

/**
 * External Dependencies
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * Internal Dependencies
 */
import type { FormRevision } from '@emforms/schema';
import { getClientRegistry } from '../../src/client';
import { accepted } from '../../src/client/uploads';
import { control, mount, shell, stubFetch, type } from '../support/dom';

/** Form with one file field. */
const upload: FormRevision = {
  schemaVersion: 1,
  formId: 'frm_01upload',
  rev: 1,
  createdAt: '2026-11-15T10:00:00.000Z',
  spam: { turnstile: false, honeypot: false, minFillMs: 2000 },
  definition: {
    fields: [
      {
        id: 'q_cv',
        type: 'core/file',
        typeVersion: 1,
        label: 'CV',
        required: true,
        settings: { accept: ['.pdf'], maxBytes: 1000, maxFiles: 2 },
      },
    ],
    logic: [],
    endings: [{ id: 'e_main', title: 'Thanks', body: '' }],
    display: {
      mode: 'classic',
      layout: 'inline',
      theme: { id: 'core/base' },
      progress: 'none',
      labels: { submit: 'Send', next: 'Next', back: 'Back' },
    },
  },
};

/** Recorded fake XHR. */
interface FakeXhr {
  /** URL opened. */
  url: string;
  /** Headers set. */
  headers: Record<string, string>;
  /** Body sent. */
  body: unknown;
}

/** Installs a fake XMLHttpRequest that answers each upload with an id. */
function stubXhr(): FakeXhr[] {
  const sent: FakeXhr[] = [];
  /** Minimal XHR double. */
  class Xhr {
    upload = { onprogress: null as ((e: ProgressEvent) => void) | null };
    status = 0;
    responseText = '';
    onloadend: (() => void) | null = null;
    rec: FakeXhr = { url: '', headers: {}, body: null };
    /** Records the URL. */
    open(_m: string, url: string): void {
      this.rec.url = url;
    }
    /** Records a header. */
    setRequestHeader(k: string, v: string): void {
      this.rec.headers[k] = v;
    }
    /** Sends: one progress event, then success. */
    send(body: unknown): void {
      this.rec.body = body;
      sent.push(this.rec);
      const n = sent.length;
      setTimeout(() => {
        this.upload.onprogress?.({ lengthComputable: true, loaded: 5, total: 10 } as ProgressEvent);
        this.status = 200;
        this.responseText = JSON.stringify({ success: true, data: { uploadId: `upl_${n}` } });
        this.onloadend?.();
      }, 0);
    }
    /** No-op. */
    abort(): void {}
  }
  vi.stubGlobal('XMLHttpRequest', Xhr);
  return sent;
}

/** Puts files on a file input and fires change. */
function pick(input: HTMLInputElement, files: File[]): void {
  Object.defineProperty(input, 'files', { configurable: true, value: files });
  input.dispatchEvent(new Event('change', { bubbles: true }));
}

describe('uploads', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('checks files with the schema rule (accept list, active types refused)', () => {
    const f = new File(['x'], 'cv.PDF', { type: 'application/pdf' });
    expect(accepted(f, ['.pdf'])).toBe(true);
    expect(accepted(f, ['image/*'])).toBe(false);
    expect(accepted(f, ['application/pdf'])).toBe(true);
    expect(accepted(f, [])).toBe(false);
    expect(accepted(new File(['x'], 'x.svg', { type: 'image/svg+xml' }), ['image/*'])).toBe(false);
  });

  it('uploads each file alone with token and name headers, then submits only ids', async () => {
    const xhrs = stubXhr();
    const calls = stubFetch((route) => (route === 'token' ? [200, { token: 'tok_fresh' }] : [200, { ok: true }]));
    const form = mount(upload);
    const input = control(form, 'q_cv');
    pick(input, [
      new File(['%PDF-1'], 'cv one.pdf', { type: 'application/pdf' }),
      new File(['%PDF-2'], 'b.pdf', { type: 'application/pdf' }),
    ]);
    await vi.waitFor(() => expect(xhrs).toHaveLength(2));
    expect(xhrs[0]?.url).toBe('/_emdash/api/plugins/emforms/upload?form=frm_01upload&field=q_cv');
    expect(xhrs[0]?.headers['x-emdash-request']).toBe('1');
    expect(xhrs[0]?.headers['x-emforms-token']).toBe('tok_fresh');
    expect(xhrs[0]?.headers['x-emforms-filename']).toBe('cv%20one.pdf');
    expect(xhrs[0]?.url).not.toContain('one.pdf');
    form.requestSubmit();
    await vi.waitFor(() => expect(calls.some((c) => c.route === 'submit')).toBe(true));
    expect(calls.find((c) => c.route === 'submit')?.body.answers).toEqual({ q_cv: ['upl_1', 'upl_2'] });
  });

  it('refuses files that are too big or of the wrong type before sending', async () => {
    const xhrs = stubXhr();
    stubFetch(() => [200, { token: 't' }]);
    const form = mount(upload);
    const error = (): string => shell(form, 'q_cv').querySelector('[data-emf-error]')?.textContent ?? '';
    pick(control(form, 'q_cv'), [new File(['x'.repeat(2000)], 'big.pdf', { type: 'application/pdf' })]);
    await vi.waitFor(() => expect(error()).toBe('Pick a file of 1000 B or less.'));
    pick(control(form, 'q_cv'), [new File(['x'], 'a.exe', { type: 'application/x-msdownload' })]);
    await vi.waitFor(() => expect(error()).toBe('Pick a file of an allowed type.'));
    expect(xhrs).toHaveLength(0);
  });

  it('removes a picked file', async () => {
    stubXhr();
    stubFetch(() => [200, { token: 't' }]);
    const form = mount(upload);
    pick(control(form, 'q_cv'), [new File(['%PDF'], 'a.pdf', { type: 'application/pdf' })]);
    await vi.waitFor(() => expect(form.querySelector('[data-emf-remove]')).not.toBeNull());
    const remove = form.querySelector<HTMLButtonElement>('[data-emf-remove]') as HTMLButtonElement;
    expect(remove.getAttribute('aria-label')).toBe('Remove a.pdf');
    remove.click();
    await vi.waitFor(() => expect(form.querySelectorAll('.emf-file__item')).toHaveLength(0));
    // the removal is said, not only seen (WCAG 4.1.3), and focus stays on the field
    await vi.waitFor(() => expect(form.querySelector('[data-emf-live]')?.textContent).toBe('a.pdf removed.'));
    expect(document.activeElement).toBe(control(form, 'q_cv'));
  });

  it('hides the drop zone once the field has all its files, and brings it back on remove', async () => {
    stubXhr();
    stubFetch(() => [200, { token: 't' }]);
    const form = mount(upload);
    const field = shell(form, 'q_cv');
    pick(control(form, 'q_cv'), [new File(['%PDF'], 'a.pdf', { type: 'application/pdf' })]);
    await vi.waitFor(() => expect(form.querySelectorAll('.emf-file__item')).toHaveLength(1));
    expect(field.hasAttribute('data-full')).toBe(false);
    pick(control(form, 'q_cv'), [new File(['%PDF'], 'b.pdf', { type: 'application/pdf' })]);
    await vi.waitFor(() => expect(field.hasAttribute('data-full')).toBe(true));
    // the zone (with the focused input) goes away: focus lands on the newest file's remove button
    expect(document.activeElement?.getAttribute('aria-label')).toBe('Remove b.pdf');
    form.querySelector<HTMLButtonElement>('[data-emf-remove]')?.click();
    await vi.waitFor(() => expect(field.hasAttribute('data-full')).toBe(false));
  });
});

describe('beacons', () => {
  let beacons: Array<{ url: string; body: string }>;
  beforeEach(() => {
    beacons = [];
    Object.defineProperty(navigator, 'sendBeacon', {
      configurable: true,
      value: (url: string, body: string) => {
        beacons.push({ url, body });
        return true;
      },
    });
    stubFetch(() => [200, { token: 't' }]);
  });
  afterEach(() => vi.unstubAllGlobals());

  it('sends view, then start on first input, with no answers', async () => {
    const form = mount(upload);
    await vi.waitFor(() => expect(beacons).toHaveLength(1));
    expect(beacons[0]?.url).toBe('/_emdash/api/plugins/emforms/events');
    expect(JSON.parse(beacons[0]?.body ?? '')).toEqual({
      token: 'tok_ssr',
      events: [{ name: 'view', formId: 'frm_01upload' }],
    });
    type(control(form, 'q_cv'), '');
    type(control(form, 'q_cv'), '');
    await vi.waitFor(() => expect(beacons).toHaveLength(2));
    expect(JSON.parse(beacons[1]?.body ?? '').events).toEqual([{ name: 'start', formId: 'frm_01upload' }]);
  });

  it('lets add-ons queue their own events', async () => {
    const form = mount(upload);
    getClientRegistry().track(form, 'reach:q_cv', 3);
    await vi.waitFor(() => expect(beacons.length).toBeGreaterThan(0));
    expect(beacons.flatMap((b) => JSON.parse(b.body).events)).toContainEqual({
      name: 'reach:q_cv',
      formId: 'frm_01upload',
      value: 3,
    });
  });

  it('sends nothing from the builder preview', async () => {
    mount(upload, {}, { preview: true });
    await new Promise((r) => setTimeout(r, 5));
    expect(beacons).toHaveLength(0);
  });
});
