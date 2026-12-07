/**
 * Client Types
 */

/**
 * Internal Dependencies
 */
import type { Field, Id } from '@emforms/schema';
import type { LogicState } from '@emforms/schema/logic';
import type { ClientConfig } from '../shared/protocol';

/** Where the runtime runs: the page, or the builder preview's shadow root. */
export type RuntimeRoot = Document | ShadowRoot;

/** Options of `start()`. */
export interface StartOptions {
  /** Builder preview: validate and step, never send, no beacons. */
  preview?: boolean;
}

/** One file picked for a file field (JS path). */
export interface UploadItem {
  /** The file. */
  file: File;
  /** Upload id once stored. */
  id: string | null;
  /** In flight. */
  pending: Promise<void> | null;
  /** Upload failed. */
  failed: boolean;
  /** List row in the field. */
  row: HTMLElement;
}

/** Hooks the conversational chunk installs. */
export interface ModeHooks {
  /** Moves focus into a newly shown step. */
  focus?(shell: HTMLElement): void;
  /** Runs after each step change. */
  afterStep?(): void;
  /** Resets the Turnstile widget after a rejected submit (set by the Turnstile chunk). */
  resetTurnstile?(): void;
}

/** Runtime state of one form. */
export interface FormState {
  /** The `<form data-emf>`. */
  form: HTMLFormElement;
  /** Root the form lives in. */
  root: RuntimeRoot;
  /** Parsed config. */
  cfg: ClientConfig;
  /** Start options. */
  opts: StartOptions;
  /** One question per screen. */
  conversational: boolean;
  /** Field shells in form order (`[data-emf-step]`). */
  shells: HTMLElement[];
  /** Page wrappers. */
  pages: HTMLElement[];
  /** Slim fields by id. */
  fields: Map<Id, Field>;
  /** Last logic result. */
  logic: LogicState;
  /** Current unit index (page in classic, step in conversational). */
  current: number;
  /** Units visited before the current one (Back pops it). */
  history: number[];
  /** Token to send (fresh after the first interaction). */
  token: string;
  /** Fresh token request in flight or done. */
  tokenReq: Promise<string> | null;
  /** Random key per form instance (same on retries). */
  idem: string | null;
  /** First interaction seen. */
  started: boolean;
  /** Submit in flight. */
  sending: boolean;
  /** Picked files per field. */
  uploads: Map<Id, UploadItem[]>;
  /** Fields the visitor has left at least once. */
  touched: Set<Id>;
  /** Mode hooks. */
  hooks: ModeHooks;
  /** Conversational: the last answer change came from a pointer or a shortcut key (it may auto-advance). */
  picked?: boolean;
}
