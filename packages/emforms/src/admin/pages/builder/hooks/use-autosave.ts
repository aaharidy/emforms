/**
 * useAutosave
 *
 * Saves the draft 1 s after the last change and never loses it: a pending save also runs when the builder closes
 * (in-app navigation), when the tab is hidden, and with `keepalive` when the page unloads. A piece the server
 * refuses is held back (kept on screen, not sent) so it never blocks the rest of the draft.
 */

/**
 * External Dependencies
 */
import { type Dispatch, useCallback, useEffect, useRef, useState } from 'react';

/**
 * Internal Dependencies
 */
import { ApiError, type ApiPathError, type SaveDraftInput, saveDraft } from '@/admin/lib/api';
import type { BuilderAction, BuilderState } from '../state';
import { holdBack } from './hold-back';
import { savePayload } from './save-payload';

/** How many times one save may hold pieces back and try again. */
const HOLD_ROUNDS = 3;

/** Autosave delay. */
export const AUTOSAVE_MS = 1000;

/** Save state shown in the header. */
export type SaveStatus =
  | { kind: 'saved' }
  | { kind: 'saving' }
  | { kind: 'unsaved' }
  | { kind: 'error'; message: string; errors: ApiPathError[] }
  | { kind: 'held'; errors: ApiPathError[] }
  | { kind: 'conflict' };

/** Autosave result. */
export interface Autosave {
  /** Header status. */
  status: SaveStatus;
  /** Saves now; resolves with the latest revision. */
  flush: () => Promise<string>;
}

/** Wires autosave for the builder state. */
export function useAutosave(state: BuilderState, dispatch: Dispatch<BuilderAction>): Autosave {
  const [status, setStatus] = useState<SaveStatus>({ kind: 'saved' });
  const ref = useRef(state);
  ref.current = state;
  const inFlight = useRef<Promise<string> | null>(null);
  const conflict = useRef(false);
  const alive = useRef(true);
  // What the server has now: the base a refused piece falls back to.
  const saved = useRef<SaveDraftInput>(savePayload(state));
  // Pieces the last save kept local.
  const held = useRef(false);

  /** Sends one payload; on a 422 holds the refused pieces back and tries again. */
  const send = useCallback(
    async (
      first: SaveDraftInput,
      init: RequestInit,
    ): Promise<{ revision: string; sent: SaveDraftInput; held: ApiPathError[] }> => {
      let payload = first;
      let kept: ApiPathError[] = [];
      for (let round = 0; ; round += 1) {
        try {
          const out = await saveDraft(payload, init);
          return { revision: out.revision, sent: payload, held: kept };
        } catch (e) {
          const fallback =
            e instanceof ApiError && e.status === 422 && round < HOLD_ROUNDS
              ? holdBack(payload, saved.current, e.errors)
              : null;
          if (!fallback) throw e;
          payload = fallback.payload;
          kept = [...kept, ...fallback.held];
        }
      }
    },
    [],
  );

  /** Sends the current snapshot once (queued behind a running save). */
  const save = useCallback(
    async (init: RequestInit = {}): Promise<string> => {
      if (inFlight.current) await inFlight.current.catch(() => undefined);
      const s = ref.current;
      if (!s.dirty || conflict.current) return s.revision;
      if (alive.current) setStatus({ kind: 'saving' });
      const run = send(savePayload(s), init)
        .then((out) => {
          saved.current = { ...out.sent, revision: out.revision };
          held.current = out.held.length > 0;
          ref.current = { ...ref.current, revision: out.revision, dirty: ref.current.version !== s.version };
          if (!alive.current) return out.revision;
          dispatch({ type: 'saved', revision: out.revision, version: s.version });
          if (ref.current.version !== s.version) setStatus({ kind: 'unsaved' });
          else setStatus(out.held.length ? { kind: 'held', errors: out.held } : { kind: 'saved' });
          return out.revision;
        })
        .catch((e: unknown) => {
          if (e instanceof ApiError && e.code === 'DRAFT_CONFLICT') {
            conflict.current = true;
            if (alive.current) setStatus({ kind: 'conflict' });
          } else if (alive.current) {
            const errors = e instanceof ApiError ? e.errors : [];
            setStatus({ kind: 'error', message: e instanceof Error ? e.message : String(e), errors });
          }
          throw e;
        })
        .finally(() => {
          inFlight.current = null;
        });
      inFlight.current = run;
      return run;
    },
    [dispatch, send],
  );

  useEffect(() => {
    if (!state.dirty || state.version === 0) return;
    setStatus((prev) => (prev.kind === 'conflict' ? prev : { kind: 'unsaved' }));
    const timer = setTimeout(() => void save().catch(() => undefined), AUTOSAVE_MS);
    return () => clearTimeout(timer);
  }, [state.version, state.dirty, save]);

  useEffect(() => {
    alive.current = true;
    /** Saves at once when the tab is hidden (switching apps, closing the laptop). */
    const onHidden = (): void => {
      if (document.visibilityState === 'hidden' && ref.current.dirty) void save().catch(() => undefined);
    };
    /** Last chance on unload: a keepalive request outlives the page. */
    const onHide = (): void => {
      if (ref.current.dirty) void save({ keepalive: true }).catch(() => undefined);
    };
    /** Asks before a full reload or close while a change is not on the server. */
    const onLeave = (e: BeforeUnloadEvent): void => {
      if (ref.current.dirty || held.current) e.preventDefault();
    };
    document.addEventListener('visibilitychange', onHidden);
    window.addEventListener('pagehide', onHide);
    window.addEventListener('beforeunload', onLeave);
    return () => {
      document.removeEventListener('visibilitychange', onHidden);
      window.removeEventListener('pagehide', onHide);
      window.removeEventListener('beforeunload', onLeave);
      // Leaving the builder inside the admin (sidebar, breadcrumb): send the pending change now.
      alive.current = false;
      if (ref.current.dirty) void save().catch(() => undefined);
    };
  }, [save]);

  return { status, flush: save };
}
