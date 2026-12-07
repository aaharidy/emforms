/**
 * Core Field Render Context
 *
 * The contract `FieldRenderContext` plus what core renderers need. Add-on renderers get the same object.
 */

/**
 * Internal Dependencies
 */
import type { FieldRenderContext, Html } from '@emforms/schema';
import type { TextSource } from './i18n';

/** A file kept from a rejected no-JS submit. */
export interface KeptFile {
  /** Pending upload id. */
  uploadId: string;
  /** Original name (shown, never logged). */
  filename: string;
}

/** Context every renderer receives (a superset of `FieldRenderContext`). */
export interface CoreFieldContext<TSettings extends object = Record<string, unknown>>
  extends FieldRenderContext<TSettings> {
  /** Messages and translations. */
  text: TextSource;
  /** Label as safe HTML (translated, markup, recall). */
  label: Html;
  /** Description as safe HTML, or null. */
  description: Html | null;
  /** Error text for `error`, or null. */
  errorText: string | null;
  /** Static `required` attribute allowed (always required, not a logic target). */
  requiredAttr: boolean;
  /** Question number in form order (1-based; 0 for layout blocks). */
  number: number;
  /** Files kept from a no-JS reject. */
  keptFiles: KeptFile[];
  /** Renders inline markup with recall (for option labels, consent text, statement body). */
  markup(src: string): Html;
}

/** Context of any field type (helpers accept every settings shape). */
export type AnyFieldContext = CoreFieldContext<object>;

/** Narrows a renderer context to the core one (always true inside `renderForm`). */
export function isCoreContext(ctx: FieldRenderContext): ctx is CoreFieldContext {
  return 'text' in ctx && 'label' in ctx;
}

/** Builds `aria-describedby` with extra ids placed before the error id. */
export function describedByWith(ctx: FieldRenderContext<object>, ...extra: string[]): string {
  const parts = ctx.describedBy.split(' ').filter(Boolean);
  const err = parts.pop();
  return [...parts, ...extra, ...(err ? [err] : [])].join(' ');
}
