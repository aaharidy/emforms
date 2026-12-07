/**
 * Preview Sheets
 *
 * The real theme CSS from `@emforms/render` plus a small builder sheet (selection outline, "Hidden by logic" tag),
 * adopted into the preview shadow root.
 */

/**
 * Internal Dependencies
 */
import baseCss from '@emforms/render/themes/base.css?inline';
import contrastCss from '@emforms/render/themes/contrast.css?inline';
import paperCss from '@emforms/render/themes/paper.css?inline';

/** Builder-only rules; unlayered, so they win over the `@layer emforms` theme rules. The root wrapper (not `:host`) holds
 * padding and the stand-in site font, because the admin's preflight `*` rules beat `:host` from outside. */
const BUILDER_CSS = `
.emf-admin-preview-root { box-sizing: border-box; min-block-size: 100%; padding: 28px 32px; background: #ffffff; color: #18181b; color-scheme: light; font: 16px/1.5 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; }
.emf [data-field] { position: relative; border-radius: 8px; outline: 2px solid transparent; outline-offset: 6px; cursor: pointer; }
.emf [data-field]:hover { outline-color: color-mix(in srgb, var(--emf-accent) 30%, transparent); }
.emf [data-field][data-selected] { outline-color: var(--emf-accent); }
.emf [data-field][data-selected][data-emf-tag][hidden] { display: block; opacity: .55; }
.emf [data-field][data-selected][data-emf-tag][hidden]::before { content: attr(data-emf-tag); position: absolute; inset-block-start: -10px; inset-inline-end: 8px; padding: 4px 6px; border-radius: 4px; font: 600 11px/1 ui-monospace, monospace; background: var(--emf-text); color: #ffffff; z-index: 1; }
.emf[data-layout="fullpage"] { min-block-size: 480px; }
.emf-admin-empty { margin: 0; color: #5f5f66; font: 14px/1.5 system-ui, sans-serif; }
`;

/** Theme sheets in load order, then the builder sheet. */
export const PREVIEW_SHEETS: readonly string[] = [baseCss, paperCss, contrastCss, BUILDER_CSS];
