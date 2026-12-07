/**
 * DOM Test Helpers (jsdom)
 */

/**
 * External Dependencies
 */
import { vi } from 'vitest';

/**
 * Internal Dependencies
 */
import type { FormRevision } from '@emforms/schema';
import { type StartOptions, start } from '../../src/client';
import { loadChecks } from '../../src/client/lazy';
import { type RenderFormOptions, renderForm } from '../../src/ssr';

/** Renders a revision into the document and starts the runtime. */
export function mount(
  rev: FormRevision,
  opts: Partial<RenderFormOptions> = {},
  startOpts: StartOptions = {},
): HTMLFormElement {
  document.body.innerHTML = renderForm(rev, { token: 'tok_ssr', back: '/contact', ...opts }).html;
  start(document, startOpts);
  return document.querySelector<HTMLFormElement>('form[data-emf]') as HTMLFormElement;
}

/** Shell of a field. */
export function shell(form: HTMLFormElement, id: string): HTMLElement {
  return form.querySelector<HTMLElement>(`[data-field="${id}"]`) as HTMLElement;
}

/** First control of a field (or the option with `value`). */
export function control(form: HTMLFormElement, id: string, value?: string): HTMLInputElement {
  const sel = value === undefined ? `[name="${id}"]` : `[name="${id}"][value="${value}"]`;
  return form.querySelector<HTMLInputElement>(sel) as HTMLInputElement;
}

/** Types a value and fires input + change. */
export function type(el: HTMLInputElement | HTMLTextAreaElement, value: string): void {
  el.value = value;
  el.dispatchEvent(new Event('input', { bubbles: true }));
  el.dispatchEvent(new Event('change', { bubbles: true }));
}

/** Presses a key on an element. */
export function key(el: Element, k: string, init: KeyboardEventInit = {}): KeyboardEvent {
  const e = new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true, ...init });
  el.dispatchEvent(e);
  return e;
}

/** One recorded fetch call. */
export interface FetchCall {
  /** Route name (last path part). */
  route: string;
  /** Request headers. */
  headers: Record<string, string>;
  /** Parsed JSON body. */
  body: Record<string, unknown>;
}

/** Stubs `fetch`; `reply(route, body)` returns `[status, json]` or throws for a network error. */
export function stubFetch(reply: (route: string, body: Record<string, unknown>) => [number, unknown]): FetchCall[] {
  const calls: FetchCall[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init: RequestInit) => {
      const route = String(url).split('/').pop() ?? '';
      const body = JSON.parse(String(init.body ?? '{}')) as Record<string, unknown>;
      calls.push({ route, headers: init.headers as Record<string, string>, body });
      const [status, json] = reply(route, body);
      return new Response(JSON.stringify(json), { status, headers: { 'content-type': 'application/json' } });
    }),
  );
  return calls;
}

/** Waits until the dynamic conversational chunk has set the form up. */
export async function convReady(form: HTMLFormElement): Promise<void> {
  await vi.waitFor(() => {
    if (!form.classList.contains('emf-conv-ready')) throw new Error('not ready');
  });
}

/** Text of the polite live region (after its short delay). */
export async function liveText(form: HTMLFormElement, expected: string): Promise<void> {
  await vi.waitFor(() => {
    const t = form.querySelector('[data-emf-live]')?.textContent ?? '';
    if (t !== expected) throw new Error(`live: ${t}`);
  });
}

/** Loads the lazy checks chunk, as the first focus or press does in a browser (later calls then run at once). */
export async function checksReady(): Promise<void> {
  await loadChecks();
}
