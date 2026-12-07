/**
 * @emforms/render/client
 *
 * Vanilla browser runtime, zero dependencies, progressive enhancement over the SSR HTML.
 * Same code on the site and in the builder preview (shadow root).
 */

/**
 * Internal Dependencies
 */
import { ensureToken, idemKey } from './api';
import { bootForm, states } from './boot';
import { idOf } from './dom';
import { flushOnHide, track } from './events';
import { listen, next } from './handlers';
import { goBack, goTo, pathShells, unitCount, unitShells } from './nav';
import { loadChecks } from './lazy';
import { getClientRegistry } from './registry';
import type { FormState, RuntimeRoot, StartOptions } from './types';
import { collectAnswers } from './values';

export {
  type ClientEvent,
  type ClientListener,
  type ClientRegistry,
  type ClientSession,
  type FieldEnhancer,
  getClientRegistry,
} from './registry';
export type { FormState, RuntimeRoot, StartOptions, UploadItem } from './types';

/** Page-level setup done once. */
let pageReady = false;

/** Starts every `form[data-emf]` under `root` once; safe to call again after new HTML arrives. Returns the count. */
export function start(root: RuntimeRoot = document, opts: StartOptions = {}): number {
  const registry = getClientRegistry();
  if (!pageReady) {
    pageReady = true;
    flushOnHide();
    registry.track = (form, name, value) => {
      const state = states.get(form as HTMLFormElement);
      if (state) track(state, name, value);
    };
    registry.session = (form) => {
      const state = states.get(form as HTMLFormElement);
      if (!state || state.opts.preview) return null;
      return {
        answers: () => collectAnswers(state, new Set(pathShells(state).map(idOf))),
        token: () => ensureToken(state),
        idemKey: () => idemKey(state),
      };
    };
  }
  listen(root);
  let started = 0;
  for (const form of root.querySelectorAll<HTMLFormElement>('form[data-emf]')) {
    if (!states.has(form) && bootForm(form, root, opts)) started += 1;
  }
  return started;
}

/** Programmatic control of one started form (builder preview, add-ons). */
export interface FormController {
  /** Runtime state (read-only use). */
  readonly state: FormState;
  /** Validates the current step / page and moves on. */
  next(): void;
  /** Goes back one step / page. */
  back(): void;
  /** Shows the step or page holding a field. */
  show(fieldId: string): void;
  /** Validates and sends (preview: validates only). */
  submit(): Promise<void>;
}

/** Returns the controller of a started form, or null. */
export function getController(form: HTMLFormElement): FormController | null {
  const state = states.get(form);
  if (!state) return null;
  return {
    state,
    next: () => next(state),
    back: () => goBack(state),
    show: (fieldId) => {
      for (let i = 0; i < unitCount(state); i += 1) {
        if (unitShells(state, i).some((s) => idOf(s) === fieldId)) goTo(state, i);
      }
    },
    submit: () => loadChecks().then((m) => m.submitForm(state)),
  };
}
