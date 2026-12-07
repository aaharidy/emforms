/**
 * Analytics Beacons
 *
 * `view` (half visible, once per page load) and `start` (first interaction), batched into `sendBeacon`.
 * No cookies, no ids, no answers: only the form id and the SSR token.
 */

/**
 * Internal Dependencies
 */
import type { EventsBody } from '../shared/protocol';
import type { FormState } from './types';

/** Pending batches per form (route base + token). */
const queue = new Map<string, { api: string; body: EventsBody }>();

/** Sends every queued batch. */
function flush(): void {
  for (const { api, body } of queue.values()) navigator.sendBeacon(`${api}/events`, JSON.stringify(body));
  queue.clear();
}

/** Queues one event; batches flush on the next task and when the page is hidden. */
export function track(state: FormState, name: string, value?: number): void {
  if (state.opts.preview || typeof navigator.sendBeacon !== 'function') return;
  const token = state.form.querySelector<HTMLInputElement>('[name=_token]')?.value ?? '';
  const key = `${state.cfg.api} ${token}`;
  const entry = queue.get(key) ?? { api: state.cfg.api, body: { token, events: [] } };
  entry.body.events.push({ name, formId: state.cfg.form, ...(value !== undefined ? { value } : {}) });
  if (queue.size === 0) setTimeout(flush, 0);
  queue.set(key, entry);
}

/** Sends `view` once half the form (or half the screen, for tall forms) is visible. */
export function watchView(state: FormState): void {
  if (state.opts.preview) return;
  if (typeof IntersectionObserver !== 'function') {
    track(state, 'view');
    return;
  }
  const io = new IntersectionObserver(
    (entries) => {
      const seen = entries.some((e) => e.intersectionRatio >= 0.5 || e.intersectionRect.height >= innerHeight / 2);
      if (!seen) return;
      io.disconnect();
      track(state, 'view');
    },
    { threshold: [0, 0.1, 0.25, 0.5, 1] },
  );
  io.observe(state.form);
}

/** Flushes on page hide (so no batch is lost). */
export function flushOnHide(): void {
  addEventListener('pagehide', flush);
}
