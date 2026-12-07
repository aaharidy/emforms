/**
 * Placeholder Renderer
 *
 * Wave 0 wiring proof: a safe stand-in until `renderForm()` lands (render lane).
 */

/**
 * Internal Dependencies
 */
import { h, type Html } from './html';
import { MESSAGES } from './messages';

/** Input of the placeholder renderer. */
export interface PlaceholderInput {
  /** Form slug or id the page asked for. */
  form: string;
  /** Requested mode, when given. */
  mode?: 'classic' | 'conversational';
}

/** Renders the placeholder block for one form reference. */
export function renderPlaceholder(input: PlaceholderInput): Html {
  return h`<div class="emf emf-placeholder" data-emf data-form="${input.form}" data-mode="${input.mode ?? 'classic'}"><p class="emf-placeholder__text">${MESSAGES.placeholder}</p></div>`;
}
