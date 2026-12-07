/**
 * Toasts
 *
 * Kumo toasts (the same look as EmDash's own) through one emforms manager. The host's `Toasty` context belongs to its
 * own Kumo copy, so plugin code cannot reach it; `Toaster` (rendered by the `Page` primitive) shows ours.
 * The toast repeats the action's name ("Publish changes" → "Published version 4") and may carry one action (Undo).
 */

/**
 * External Dependencies
 */
import { createKumoToastManager } from '@cloudflare/kumo';
import { useCallback } from 'react';

/** The one emforms toast manager (module-level, so toasts survive re-renders). */
export const emformsToasts: ReturnType<typeof createKumoToastManager> = createKumoToastManager();

/** One toast. */
export interface ToastInput {
  /** What happened, in a few words ("Entry moved to trash"). */
  title: string;
  /** One more line, when needed. */
  description?: string;
  /** Colour and icon. */
  tone?: 'default' | 'success' | 'error' | 'warning' | 'info';
  /** One button in the toast (Undo, View live form). */
  action?: { label: string; onClick: () => void };
  /** Milliseconds before it hides; toasts with an action stay 6 s. */
  timeout?: number;
}

/** Shows one toast; its action button closes the toast first and runs once (a second press does nothing, I3-01). */
export function showToast(input: ToastInput): void {
  const { title, description, tone = 'default', action } = input;
  let id = '';
  let used = false;
  id = emformsToasts.add({
    title,
    ...(description ? { description } : {}),
    ...(tone === 'default' ? {} : { variant: tone }),
    timeout: input.timeout ?? (action ? 6000 : 4000),
    ...(action
      ? {
          actions: [
            {
              children: action.label,
              variant: 'secondary',
              onClick: () => {
                if (used) return;
                used = true;
                emformsToasts.close(id);
                action.onClick();
              },
              'data-testid': 'emforms-toast-action',
            },
          ],
        }
      : {}),
  });
}

/** Returns a function that shows a toast. */
export function useToast(): (input: ToastInput) => void {
  return useCallback((input: ToastInput) => showToast(input), []);
}
