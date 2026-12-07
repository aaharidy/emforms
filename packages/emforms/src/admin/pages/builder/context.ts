/**
 * Builder Context
 *
 * State, dispatch and edit rights for every builder tab (no prop drilling through six tabs).
 */

/**
 * External Dependencies
 */
import { createContext, type Dispatch, useContext } from 'react';

/**
 * Internal Dependencies
 */
import type { ApiPathError } from '@/admin/lib/api';
import type { ToastInput } from '@/admin/hooks';
import type { BuilderAction, BuilderState } from './state';

/** What the builder shares. */
export interface BuilderContextValue {
  /** Current state. */
  state: BuilderState;
  /** Sends one action. */
  dispatch: Dispatch<BuilderAction>;
  /** The user cannot edit. */
  readOnly: boolean;
  /** Says something to screen readers. */
  announce: (message: string) => void;
  /** Problems the last save was refused for (field paths from the input root). */
  issues?: readonly ApiPathError[];
  /** The last save kept those pieces on screen only (everything else is saved). */
  held?: boolean;
  /** Shows a visible toast (deleted with Undo, published with a link). */
  toast?: (toast: ToastInput) => void;
  /** Opens the publish dialog (Share's "Publish now"). */
  openPublish?: () => void;
  /** Pane shown on narrow screens in the Build tab (Questions first on phones). */
  buildView?: 'outline' | 'edit' | 'preview';
  /** Switches that pane. */
  setBuildView?: (view: 'outline' | 'edit' | 'preview') => void;
}

/** The context (null outside the builder). */
export const BuilderContext = createContext<BuilderContextValue | null>(null);

/** Reads the builder context. */
export function useBuilder(): BuilderContextValue {
  const ctx = useContext(BuilderContext);
  if (!ctx) throw new Error('useBuilder must run inside the builder page.');
  return ctx;
}
