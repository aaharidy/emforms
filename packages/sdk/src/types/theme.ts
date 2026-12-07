/**
 * Theme, Template and Payment Provider Definitions
 */

/**
 * Internal Dependencies
 */
import type { FormDefinition, FormTemplate, ThemeToken } from '@emforms/schema';

/** What `defineTheme()` takes. Free ships 3 themes; Pro adds premium ones. */
export interface ThemeDef {
  /** Namespaced id, e.g. `core/default`. */
  id: string;
  /** Label in the builder. */
  label: string;
  /** Token values (`--emf-<token>`); contrast must pass 4.5:1. */
  tokens: Record<ThemeToken, string>;
  /** Optional package path of a small extra CSS file (no `:root`/`body` selectors). */
  css?: string;
  /** Supports `prefers-color-scheme: dark`. */
  darkMode?: boolean;
  /** Colour schemes the theme can show; `['dark']` for a theme that is always dark (the builder hides the choice). */
  schemes?: readonly ('light' | 'dark')[];
  /** Feature id the core checks with the add-on's `gate()` before listing or applying it (apiVersion 1.1). */
  feature?: string;
}

/** A starter form for the template picker: the schema `FormTemplate` plus an optional gate feature (apiVersion 1.1). */
export type TemplateDef = FormTemplate & {
  /** Feature id the core checks with the add-on's `gate()` before listing or applying it. */
  feature?: string;
};

/** The apiVersion 1.0 template shape; still accepted and mapped to `TemplateDef` by the core. */
export interface LegacyTemplateDef {
  /** Namespaced id, e.g. `acme/contact`. */
  id: string;
  /** Label. */
  label: string;
  /** Short description. */
  description: string;
  /** Picker group (`event` = `events`). */
  category: 'contact' | 'feedback' | 'survey' | 'hr' | 'event' | 'other';
  /** Definition copied into a new form draft. */
  definition: FormDefinition;
  /** Feature id checked with `gate()`. */
  feature?: string;
}

/** Payment provider seam (v1.1: Stripe, PayPal). Amounts are computed on the server only. */
export interface PaymentProviderDef {
  /** Namespaced id, e.g. `pro/stripe`. */
  id: string;
  /** Integration id that holds its connection. */
  integration: string;
  /** Public raw-body webhook route name (without the add-on prefix). */
  webhookRoute: string;
}
