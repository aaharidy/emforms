/**
 * @emforms/render/ssr
 *
 * Pure HTML-string rendering. Same code in the Worker, Node and the builder preview.
 */

export { type AnyFieldContext, type CoreFieldContext, describedByWith, isCoreContext, type KeptFile } from './context';
export {
  controlAttrs,
  renderErrorSlot,
  renderFieldShell,
  renderGroupShell,
  renderLabelText,
  type ShellParts,
} from './field-shell';
export * from './fields';
export { escapeHtml, type Html, type HtmlValue, h, isHtml, raw } from './html';
export { directionOf, type TextSource, textSource } from './i18n';
export { isSafeHref, markup, parseInline, plainInline, renderInline } from './markup';
export {
  CLIENT_MESSAGE_KEYS,
  ERROR_MESSAGES,
  type ErrorCode,
  MESSAGES,
  type MessageKey,
  type MessageOverrides,
} from './messages';
export { withPageHeading } from './page';
export { type PlaceholderInput, renderPlaceholder } from './placeholder';
export { FORM_ERROR_KEY, type RenderFormOptions, renderForm, safeBack, safeJson, slimDefinition } from './render-form';
export { isSafeTokenValue, TOKEN_PROPERTY, tokenStyle } from './theme';
export { logicTargets, withMode } from '../shared/logic';
export * from '../shared/protocol';
export { formatBytes, formatMessage } from '../shared/format';
