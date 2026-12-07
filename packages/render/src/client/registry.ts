/**
 * Client Registry
 *
 * `window.emforms`: shared by core and add-on scripts, safe in any load order (ported from the spike).
 */

/** Core client events; add-ons may emit their own names. */
export type ClientEvent = 'ready' | 'step' | 'submit' | 'ending' | (string & {});

/** Event callback. */
export type ClientListener = (payload: unknown) => void;

/** Enhances one rendered field element. */
export type FieldEnhancer = (element: HTMLElement) => void;

/** What an add-on script may read from a started form (never in the builder preview). */
export interface ClientSession {
  /** Typed answers of the questions on the visited path (logic-hidden ones left out). */
  answers(): Record<string, unknown>;
  /** The fresh form token (fetched once; the SSR token when that fails). */
  token(): Promise<string>;
  /** The form instance's idempotency key, the same one the submit sends. */
  idemKey(): string;
}

/** The `window.emforms` object. */
export interface ClientRegistry {
  /** Listens to an event; replays past events so late listeners still see them. */
  on(event: ClientEvent, fn: ClientListener): void;
  /** Emits an event to every listener. */
  emit(event: ClientEvent, payload: unknown): void;
  /** Registers an enhancer for a field type id (runs on each matching field when its form starts). */
  field(type: string, enhancer: FieldEnhancer): void;
  /** Queues an analytics event for a form (sent by beacon; never put answers in it). */
  track(form: HTMLElement, name: string, value?: number): void;
  /** Session of a started form; null before `start()`, in the preview or for other elements. */
  session(form: HTMLElement): ClientSession | null;
  /** Enhancers by field type id. */
  readonly enhancers: ReadonlyMap<string, FieldEnhancer>;
  /** Past events (replayed to late listeners). */
  readonly history: ReadonlyArray<{ event: ClientEvent; payload: unknown }>;
}

/** Returns `window.emforms`, creating it on first use. */
export function getClientRegistry(): ClientRegistry {
  const w = window as unknown as { emforms?: ClientRegistry };
  if (w.emforms) return w.emforms;
  const listeners = new Map<string, ClientListener[]>();
  const enhancers = new Map<string, FieldEnhancer>();
  const history: Array<{ event: ClientEvent; payload: unknown }> = [];
  const registry: ClientRegistry = {
    enhancers,
    history,
    /** Adds a listener and replays history. */
    on(event, fn) {
      listeners.set(event, [...(listeners.get(event) ?? []), fn]);
      for (const past of history) if (past.event === event) fn(past.payload);
    },
    /** Records and dispatches an event. */
    emit(event, payload) {
      history.push({ event, payload });
      for (const fn of listeners.get(event) ?? []) fn(payload);
    },
    /** Stores a field enhancer. */
    field(type, enhancer) {
      enhancers.set(type, enhancer);
    },
    /** Replaced by `start()`; a no-op before. */
    track() {},
    /** Replaced by `start()`; null before. */
    session: () => null,
  };
  w.emforms = registry;
  return registry;
}
