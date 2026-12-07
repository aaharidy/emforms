/**
 * Registry Barrel
 *
 * Reads the `@emforms/sdk` registry and merges add-ons into the core plugin.
 */

export { type CatalogItem, canApply, listTemplates, listThemes, toTemplateDef } from './catalog';
export { addonCollection, addonSettingKey, buildAddonContext, type RouteCtx, siteOrigin } from './context';
export { createCoreAccess } from './core-access';
export { addonRouteError, runAddonRoute, verifyRouteToken } from './dispatch';
export { createAnswerValidators } from './fields';
export { createHookRunner } from './hooks';
export {
  type ActiveInboxSource,
  getInboxSourceRow,
  inboxSourceOf,
  inboxSourcesFor,
  readInboxSource,
} from './inbox';
export { boundAddon, type MergedAddons, mergeAddons, type SkippedAddon } from './merge';
export { type AddonBlock, type AddonBlockDetails, type AddonRun, runAddon } from './run';
export {
  ADDON_SECRET_PREFIX,
  addonSecretAad,
  addonSecretKey,
  type CoreSecretSealer,
  createAddonSecrets,
  type SealerFactory,
  setSecretSealer,
} from './secrets';
export { isAddonEnabled, saveAddonEnabled } from './state';
