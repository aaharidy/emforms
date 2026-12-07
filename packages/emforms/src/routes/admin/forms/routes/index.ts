/**
 * Forms Routes Barrel
 */

/**
 * EmDash / Astro Dependencies
 */
import type { PluginRoute } from 'emdash';

/**
 * Internal Dependencies
 */
import { formsCatalogRoute } from './catalog';
import { formsCreateRoute } from './create';
import { formsDeleteRoute } from './delete';
import { formsDeliveriesRoute } from './deliveries';
import { formsDuplicateRoute } from './duplicate';
import { formsGetRoute } from './get';
import { formsListRoute } from './list';
import { formsOptionsRoute } from './options';
import { formsPublishRoute } from './publish';
import { formsRestoreRoute } from './restore-version';
import { formsSaveDraftRoute } from './save-draft';
import { formsSetStatusRoute } from './set-status';
import { formsStatsRoute } from './stats';
import { formsVersionsRoute } from './versions';

/** Forms routes keyed by route name. */
export function formsRoutes(): Record<string, PluginRoute> {
  return {
    'forms/list': formsListRoute,
    'forms/options': formsOptionsRoute,
    'forms/stats': formsStatsRoute,
    'forms/catalog': formsCatalogRoute,
    'forms/create': formsCreateRoute,
    'forms/get': formsGetRoute,
    'forms/save-draft': formsSaveDraftRoute,
    'forms/publish': formsPublishRoute,
    'forms/versions': formsVersionsRoute,
    'forms/restore-version': formsRestoreRoute,
    'forms/duplicate': formsDuplicateRoute,
    'forms/set-status': formsSetStatusRoute,
    'forms/delete': formsDeleteRoute,
    'forms/deliveries': formsDeliveriesRoute,
  } as Record<string, PluginRoute>;
}
