/**
 * Form Renderer Adapter
 *
 * Implements the engine's `FormRenderer` port with `@emforms/render`.
 */

/**
 * External Dependencies
 */
import { renderForm } from '@emforms/render/ssr';

/**
 * Internal Dependencies
 */
import type { FormRenderer, FormRenderInput } from '@/engine/deps';

/** Renders the form, its ending or the closed note through `@emforms/render`. */
function render(input: FormRenderInput): string {
  return renderForm(input.revision, {
    token: input.token,
    mode: input.mode,
    action: input.action,
    back: input.back,
    draft: input.draft ? { ref: input.draftRef ?? '', data: input.draft } : null,
    ending: input.ending?.id ?? null,
    closed: input.closed,
    closedReason: input.closedReason,
    turnstileSiteKey: input.turnstileSiteKey,
    attributes: input.attributes,
    query: input.query,
  }).html;
}

/** The renderer used by the engine. */
export const formRenderer: FormRenderer = { render };
