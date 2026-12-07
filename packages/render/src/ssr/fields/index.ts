/**
 * SSR Field Renderers Registry
 *
 * One file per core field type. Add-on renderers are passed to `renderForm` and get the same context.
 */

/**
 * Internal Dependencies
 */
import type { FieldRenderContext, Html } from '@emforms/schema';
import type { CoreFieldContext } from '../context';
import { renderChoiceField } from './choice';
import { renderConsentField } from './consent';
import { renderDateField } from './date';
import { renderEmailField } from './email';
import { renderFileField } from './file';
import { renderHiddenField } from './hidden';
import { renderLongTextField } from './long-text';
import { renderNpsField } from './nps';
import { renderNumberField } from './number';
import { renderPageBreakField } from './page-break';
import { renderPhoneField } from './phone';
import { renderRatingField } from './rating';
import { renderScaleField } from './scale';
import { renderShortTextField } from './short-text';
import { renderStatementField } from './statement';
import { renderUrlField } from './url';
import { renderYesNoField } from './yes-no';

/** Renders one field to safe HTML (add-on contract). */
export type FieldRenderer = (ctx: FieldRenderContext) => Html;

/** Core renderer (receives the full core context). */
export type CoreFieldRenderer = (ctx: CoreFieldContext) => Html;

/** Erases the settings type of a renderer (settings are validated by the schema before render). */
export function asRenderer<S extends object>(fn: (ctx: CoreFieldContext<S>) => Html): CoreFieldRenderer {
  return fn as unknown as CoreFieldRenderer;
}

/** Core field renderers keyed by type id (all 17). */
export const coreFieldRenderers: Readonly<Record<string, CoreFieldRenderer>> = {
  'core/short_text': asRenderer(renderShortTextField),
  'core/long_text': asRenderer(renderLongTextField),
  'core/email': asRenderer(renderEmailField),
  'core/phone': asRenderer(renderPhoneField),
  'core/url': asRenderer(renderUrlField),
  'core/number': asRenderer(renderNumberField),
  'core/date': asRenderer(renderDateField),
  'core/choice': asRenderer(renderChoiceField),
  'core/yes_no': asRenderer(renderYesNoField),
  'core/consent': asRenderer(renderConsentField),
  'core/rating': asRenderer(renderRatingField),
  'core/nps': asRenderer(renderNpsField),
  'core/scale': asRenderer(renderScaleField),
  'core/file': asRenderer(renderFileField),
  'core/hidden': asRenderer(renderHiddenField),
  'core/statement': asRenderer(renderStatementField),
  'core/page_break': asRenderer(renderPageBreakField),
};

export {
  renderChoiceField,
  renderConsentField,
  renderDateField,
  renderEmailField,
  renderFileField,
  renderHiddenField,
  renderLongTextField,
  renderNpsField,
  renderNumberField,
  renderPageBreakField,
  renderPhoneField,
  renderRatingField,
  renderScaleField,
  renderShortTextField,
  renderStatementField,
  renderUrlField,
  renderYesNoField,
};
