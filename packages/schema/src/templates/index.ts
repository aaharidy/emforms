/**
 * Free Templates
 *
 * The 4 core templates. Add-ons register more through the SDK registry. Each one is validated in tests.
 */

/**
 * Internal Dependencies
 */
import type { FormTemplate } from '../types/template';
import { contactTemplate } from './contact';
import { feedbackTemplate } from './feedback';
import { jobApplicationTemplate } from './job-application';
import { npsTemplate } from './nps';

export { contactTemplate, feedbackTemplate, jobApplicationTemplate, npsTemplate };

/** The 4 Free templates, in dialog order. */
export const CORE_TEMPLATES: readonly FormTemplate[] = [
  contactTemplate,
  feedbackTemplate,
  npsTemplate,
  jobApplicationTemplate,
];

/** A deep copy of a core template by id (safe to edit), or null. */
export function getTemplate(id: string): FormTemplate | null {
  const t = CORE_TEMPLATES.find((x) => x.id === id);
  return t ? (JSON.parse(JSON.stringify(t)) as FormTemplate) : null;
}
