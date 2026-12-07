/**
 * Preview Steps
 *
 * What the preview stepper walks through: one question per step in conversational mode, one page per step in
 * classic mode (a form without page breaks is one step).
 */

/**
 * Internal Dependencies
 */
import type { FormDefinition } from '@emforms/schema';
import { conversationalSteps } from './render-preview';

/** One step: the field ids it holds. */
export interface PreviewStep {
  /** Field ids on this step (page breaks left out). */
  ids: string[];
}

/** Steps for a display mode. */
export function previewSteps(def: FormDefinition, mode: 'classic' | 'conversational'): PreviewStep[] {
  if (mode === 'conversational') return conversationalSteps(def).map((f) => ({ ids: [f.id] }));
  const pages: PreviewStep[] = [{ ids: [] }];
  for (const f of def.fields) {
    if (f.type === 'core/page_break') {
      if (pages.at(-1)?.ids.length) pages.push({ ids: [] });
      continue;
    }
    pages.at(-1)?.ids.push(f.id);
  }
  return pages.filter((p) => p.ids.length);
}
