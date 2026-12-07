/**
 * Form Template Types
 */

/**
 * Internal Dependencies
 */
import type { FormDefinition } from './form';
import type { FormSettings } from './settings';

/** Template group in the "New form" dialog. */
export type TemplateCategory = 'contact' | 'feedback' | 'survey' | 'hr' | 'events' | 'sales' | 'other';

/** A ready-made form. Core ships 4 (`core/*`); add-ons add their own through the registry. */
export interface FormTemplate {
  /** Namespaced id, e.g. `core/contact`. */
  id: `${string}/${string}`;
  /** Dialog title. */
  title: string;
  /** One-line description. */
  description: string;
  /** Dialog group. */
  category: TemplateCategory;
  /** Suggested admin title and slug of the new form. */
  suggested: { title: string; slug: string };
  /** Public definition (validated in tests). */
  definition: FormDefinition;
  /** Private settings; `notify` is empty (the core adds a team rule to the maker's address on create). */
  settings: FormSettings;
}
