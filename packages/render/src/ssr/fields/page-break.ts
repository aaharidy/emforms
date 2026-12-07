/**
 * core/page_break Renderer
 */

/**
 * Internal Dependencies
 */
import { h, type Html } from '../html';

/** Page breaks are not fields: `renderForm` turns them into page wrappers, so this renders nothing. */
export function renderPageBreakField(): Html {
  return h``;
}
