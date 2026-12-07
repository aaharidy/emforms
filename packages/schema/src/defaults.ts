/**
 * Defaults for New Forms
 */

/**
 * Internal Dependencies
 */
import { DEFAULT_MIN_FILL_MS } from './limits';
import type { DisplayLabels, FormDisplay, FormMode } from './types/display';
import type { FormDefinition } from './types/form';
import type { FormSettings, SpamSettings } from './types/settings';

/** Default button labels. */
export const DEFAULT_LABELS: Readonly<DisplayLabels> = { submit: 'Submit', next: 'Next', back: 'Back' };

/** Theme every new form starts with. */
export const DEFAULT_THEME_ID = 'core/default';

/** Id of the ending a new form gets. */
export const DEFAULT_ENDING_ID = 'e_thanks';

/** Display of a new form. */
export function defaultDisplay(mode: FormMode = 'classic'): FormDisplay {
  return {
    mode,
    layout: mode === 'conversational' ? 'fullpage' : 'inline',
    theme: { id: DEFAULT_THEME_ID },
    progress: mode === 'conversational' ? 'bar' : 'none',
    labels: { ...DEFAULT_LABELS },
  };
}

/** Empty definition: no fields, no logic, one thank-you ending. */
export function createEmptyDefinition(mode: FormMode = 'classic'): FormDefinition {
  return {
    fields: [],
    logic: [],
    endings: [{ id: DEFAULT_ENDING_ID, title: 'Thank you!', body: 'Your answers were sent.' }],
    display: defaultDisplay(mode),
  };
}

/** Spam layers of a new form: honeypot and fill time on, Turnstile off until keys are set. */
export function defaultSpamSettings(): SpamSettings {
  return { turnstile: false, honeypot: true, minFillMs: DEFAULT_MIN_FILL_MS };
}

/** Private settings of a new form (the admin adds a notification rule to the site address). */
export function defaultFormSettings(): FormSettings {
  return { notify: [], integrations: [], spam: defaultSpamSettings(), retentionDays: null };
}
