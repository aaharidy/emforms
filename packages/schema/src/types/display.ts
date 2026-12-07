/**
 * Display, Theme and Ending Types
 */

/**
 * Internal Dependencies
 */
import type { Id } from '../ids';

/** Theme tokens a theme may set (CSS `--emf-<token>`). */
export const THEME_TOKENS = ['accent', 'bg', 'text', 'muted', 'radius', 'font', 'fieldBg', 'error'] as const;

/** One theme token name. */
export type ThemeToken = (typeof THEME_TOKENS)[number];

/** Colour schemes: light, dark, or follow the visitor (`prefers-color-scheme`). */
export const COLOR_SCHEMES = ['light', 'dark', 'auto'] as const;

/** One colour scheme. */
export type ColorScheme = (typeof COLOR_SCHEMES)[number];

/** Reference to a registered theme plus optional token overrides. */
export interface ThemeRef {
  /** Theme id from `defineTheme()`, e.g. `core/default`. */
  id: string;
  /** Per-form token overrides. */
  tokens?: Partial<Record<ThemeToken, string>>;
  /** Colour scheme; missing = `light` (forms saved before this setting). */
  scheme?: ColorScheme;
}

/** Form mode: one long form (with page breaks) or one question per screen. */
export type FormMode = 'classic' | 'conversational';

/** Inline in the page, or a full-page layout (CSS only). */
export type FormLayout = 'inline' | 'fullpage';

/** Progress indicator. */
export type ProgressStyle = 'none' | 'bar' | 'steps';

/** Button labels shown to visitors. */
export interface DisplayLabels {
  /** Submit button. */
  submit: string;
  /** Next step / page button. */
  next: string;
  /** Previous step / page button. */
  back: string;
}

/** How the form looks. */
export interface FormDisplay {
  /** Classic or conversational. */
  mode: FormMode;
  /** Inline or full page. */
  layout: FormLayout;
  /** Theme and overrides. */
  theme: ThemeRef;
  /** Progress indicator. */
  progress: ProgressStyle;
  /** Button labels. */
  labels: DisplayLabels;
}

/** One ending screen. The first ending in the list is the default. */
export interface Ending {
  /** Stable ending id. */
  id: Id;
  /** Heading (inline markup + recall tokens). */
  title: string;
  /** Body text (inline markup + recall tokens). */
  body: string;
  /** Optional redirect after submit; relative or same-site URL. */
  redirectUrl?: string;
}
