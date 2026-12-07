/**
 * Navigation
 *
 * Pages for classic mode and next/previous steps for both modes, read from a `LogicState`.
 */

/**
 * Internal Dependencies
 */
import type { Id } from '../ids';
import type { FormDefinition } from '../types/form';
import type { LogicState } from './types';

/** One classic-mode page. */
export interface FormPage {
  /** Page break that starts the page, or null for the first page. */
  breakId: Id | null;
  /** Fields on the page, in order (the page break itself not included). */
  fieldIds: Id[];
}

/** Splits fields at `core/page_break`. Pages with no fields are dropped. */
export function pagesOf(definition: FormDefinition): FormPage[] {
  const pages: FormPage[] = [{ breakId: null, fieldIds: [] }];
  for (const f of definition.fields) {
    if (f.type === 'core/page_break') pages.push({ breakId: f.id, fieldIds: [] });
    else pages[pages.length - 1]?.fieldIds.push(f.id);
  }
  return pages.filter((p) => p.fieldIds.length > 0);
}

/** Index of the first page with a visible field after `fromPage` (-1 = before the first), or `end`. */
export function nextPage(definition: FormDefinition, state: LogicState, fromPage: number): number | 'end' {
  const pages = pagesOf(definition);
  for (let i = fromPage + 1; i < pages.length; i++) {
    if (pages[i]?.fieldIds.some((id) => state.visible.has(id))) return i;
  }
  return 'end';
}

/** Index of the nearest earlier page with a visible field, or null on the first page. */
export function previousPage(definition: FormDefinition, state: LogicState, fromPage: number): number | null {
  const pages = pagesOf(definition);
  for (let i = Math.min(fromPage, pages.length) - 1; i >= 0; i--) {
    if (pages[i]?.fieldIds.some((id) => state.visible.has(id))) return i;
  }
  return null;
}

/** Next visible screen in conversational mode after `fromId` (null = start), or `end`. Page breaks are not screens. */
export function nextField(definition: FormDefinition, state: LogicState, fromId: Id | null): Id | 'end' {
  const fields = definition.fields;
  let i = fromId === null ? 0 : fields.findIndex((f) => f.id === fromId) + 1;
  if (fromId !== null && i === 0) return 'end';
  for (; i < fields.length; i++) {
    const f = fields[i];
    if (f && f.type !== 'core/page_break' && state.visible.has(f.id)) return f.id;
  }
  return 'end';
}

/** Previous visible screen in conversational mode, or null at the start. */
export function previousField(definition: FormDefinition, state: LogicState, fromId: Id): Id | null {
  const fields = definition.fields;
  for (let i = fields.findIndex((f) => f.id === fromId) - 1; i >= 0; i--) {
    const f = fields[i];
    if (f && f.type !== 'core/page_break' && state.visible.has(f.id)) return f.id;
  }
  return null;
}

/** Visible fields in order that are still to answer before submit is allowed (required and empty). */
export function missingRequired(state: LogicState, isFilled: (id: Id) => boolean): Id[] {
  return [...state.required].filter((id) => !isFilled(id));
}
