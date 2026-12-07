/**
 * @emforms/sdk
 *
 * The add-on API (apiVersion 1.1, backward compatible with 1.0 add-ons).
 * Core uses it for its own field types, integrations and themes.
 */

export { isApiCompatible, SDK_API_VERSION } from './api-version';
export { defineField } from './define-field';
export {
  checkIntegration,
  defineIntegration,
  INTEGRATION_ID_PATTERN,
  MAX_INTEGRATION_TIMEOUT_MS,
} from './define-integration';
export { defineTheme } from './define-theme';
export { AddonError, type AddonErrorLike, type AddonErrorStatus, isAddonError } from './errors';
export { addonLifecycleHooks } from './lifecycle';
export {
  type AddonRegistry,
  defineAddon,
  getAddon,
  getRegistry,
  listAddons,
  listRenderChunks,
  registerRenderChunk,
} from './registry';
export {
  asksReconnect,
  fieldHolds,
  MAPPING_CONCEPTS,
  type SuggestOptions,
  suggestMapping,
} from './suggest-mapping';
export * from './types';
export type { FieldRenderContext, Html } from '@emforms/schema';
