/**
 * Turnstile Hook
 *
 * Lazy chunk: loads Cloudflare Turnstile only for forms with the slot and renders it explicitly. The widget puts its
 * response in a hidden `cf-turnstile-response` input, which submit reads.
 */

/**
 * Internal Dependencies
 */
import type { FormState } from './types';

/** The parts of the Turnstile API we use. */
interface TurnstileApi {
  /** Renders a widget; returns its id. */
  render(el: HTMLElement, opts: Record<string, unknown>): string;
  /** Resets after a failed submit. */
  reset(id: string): void;
}

/** Script URL (explicit render). */
export const TURNSTILE_SRC = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';

/** Widget ids per form. */
const widgets = new WeakMap<HTMLFormElement, string>();

/** One shared script load. */
let loading: Promise<TurnstileApi | null> | null = null;

/** Returns `window.turnstile` once the script has loaded (null if it cannot load). */
function load(): Promise<TurnstileApi | null> {
  const w = window as unknown as { turnstile?: TurnstileApi };
  if (w.turnstile) return Promise.resolve(w.turnstile);
  loading ??= new Promise((resolve) => {
    const s = document.createElement('script');
    s.src = TURNSTILE_SRC;
    s.async = true;
    s.onload = () => resolve(w.turnstile ?? null);
    s.onerror = () => resolve(null);
    document.head.append(s);
  });
  return loading;
}

/** Renders the widget into the form's slot (no-op without a slot or in the preview). */
export async function mountTurnstile(state: FormState): Promise<void> {
  const slot = state.form.querySelector<HTMLElement>('[data-emf-turnstile]');
  if (!slot || state.opts.preview || widgets.has(state.form)) return;
  const api = await load();
  if (!api) return;
  const id = api.render(slot, { sitekey: slot.dataset.sitekey ?? '', action: 'emforms' });
  widgets.set(state.form, id);
  state.hooks.resetTurnstile = () => api.reset(id);
}
