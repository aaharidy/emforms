/**
 * Form Boot
 *
 * Reads the config, builds the state, runs logic once and puts the form in its JS mode.
 */

/**
 * Internal Dependencies
 */
import { evaluateForm } from '@emforms/schema/logic';
import type { ClientConfig } from '../shared/protocol';
import { idOf } from './dom';
import { watchView } from './events';
import { loadChecks, preloadChecks } from './lazy';
import { goTo, isPaged, renderView, shownIds, unitCount, unitShells } from './nav';
import { type FieldEnhancer, getClientRegistry } from './registry';
import { syncLogic } from './sync';
import type { FormState, RuntimeRoot, StartOptions } from './types';

/** Runtime state per started form. */
export const states = new WeakMap<HTMLFormElement, FormState>();

/** Parses the config script; null when missing or broken (the form then stays plain HTML). */
function readConfig(form: HTMLFormElement): ClientConfig | null {
  const script = form.querySelector('script[data-emf-config]');
  try {
    const cfg = JSON.parse(script?.textContent ?? '') as ClientConfig;
    return cfg?.v === 1 ? cfg : null;
  } catch {
    return null;
  }
}

/** Builds the state of one form. */
function createState(form: HTMLFormElement, root: RuntimeRoot, opts: StartOptions, cfg: ClientConfig): FormState {
  const def = cfg.def;
  return {
    form,
    root,
    cfg,
    opts,
    conversational: form.dataset.mode === 'conversational',
    shells: Array.from(form.querySelectorAll<HTMLElement>('[data-emf-step]')),
    pages: Array.from(form.querySelectorAll<HTMLElement>('[data-emf-page]')),
    fields: new Map(def.fields.map((f) => [f.id, f])),
    logic: evaluateForm({ definition: def, answers: {} }),
    current: 0,
    history: [],
    token: form.querySelector<HTMLInputElement>('[name=_token]')?.value ?? '',
    tokenReq: null,
    idem: null,
    started: false,
    sending: false,
    uploads: new Map(),
    touched: new Set(),
    hooks: {},
  };
}

/** Opens the unit of the first server-side (draft) error, with the earlier units as the path. */
function openDraftError(state: FormState): void {
  const summary = state.form.querySelector<HTMLElement>('[data-emf-summary]');
  if (!summary || summary.hidden) return;
  const bad = state.shells.find((s) => s.classList.contains('emf-field--error'));
  if (bad && isPaged(state)) {
    for (let i = 0; i < unitCount(state); i += 1) {
      if (!unitShells(state, i).includes(bad)) continue;
      goTo(state, i);
      state.history = [];
      for (let j = 0; j < i; j += 1)
        if (unitShells(state, j).some((s) => state.logic.visible.has(idOf(s)))) state.history.push(j);
      renderView(state);
    }
  }
  summary.focus();
}

/** Fields that need a core enhancer (counter, URL fix, query fill, shuffle). */
const ENHANCED = 'textarea[data-emf-count], input[type=url], input[data-param], [data-randomize]';

/** Runs add-on enhancers now and the core ones from a lazy chunk (an add-on enhancer for a type wins). */
function enhance(form: HTMLFormElement): void {
  const registry = getClientRegistry();
  /** Runs one enhancer on every field of its type. */
  const run = (type: string, fn: FieldEnhancer): void => {
    for (const el of form.querySelectorAll<HTMLElement>(`[data-type="${type}"]`)) fn(el);
  };
  for (const [type, fn] of registry.enhancers) run(type, fn);
  if (!form.querySelector(ENHANCED)) return;
  void import('./fields').then((m) => {
    for (const [type, fn] of Object.entries(m.coreFieldEnhancers)) if (!registry.enhancers.has(type)) run(type, fn);
  });
}

/** Starts one form once; returns its state, or null when it cannot start. */
export function bootForm(form: HTMLFormElement, root: RuntimeRoot, opts: StartOptions): FormState | null {
  const existing = states.get(form);
  if (existing) return existing;
  const cfg = readConfig(form);
  if (!cfg) return null;
  const state = createState(form, root, opts, cfg);
  states.set(form, state);
  form.noValidate = true;
  form.classList.add('emf-ready');
  enhance(form);
  syncLogic(state);
  openDraftError(state);
  // the preview steps in code; a draft page is there to be fixed
  if (opts.preview || form.querySelector('[data-emf-summary]:not([hidden])')) preloadChecks();
  if (state.conversational) {
    // Enter moves on at once, so the checks come with the mode (keys typed after it never land on the old step)
    Promise.all([import('./conversational'), loadChecks().catch(() => null)])
      .then(([m]) => m.setupConversational(state))
      .catch(() => {
        state.conversational = false;
        form.dataset.mode = 'classic';
        syncLogic(state);
      });
  }
  watchView(state);
  if (!opts.preview && form.querySelector('[data-emf-turnstile]'))
    void import('./turnstile').then((m) => m.mountTurnstile(state));
  if (!opts.preview && form.querySelector('input[type=file]')) void import('./uploads').then((m) => m.watchDrops(form));
  getClientRegistry().emit('ready', {
    form: cfg.form,
    mode: form.dataset.mode ?? 'classic',
    el: form,
    paged: isPaged(state),
    fields: shownIds(state),
  });
  return state;
}
