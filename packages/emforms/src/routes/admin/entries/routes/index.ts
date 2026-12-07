/**
 * Entries Routes Barrel
 */

/**
 * EmDash / Astro Dependencies
 */
import type { PluginRoute } from 'emdash';

/**
 * Internal Dependencies
 */
import { entriesCountsRoute } from './counts';
import { entriesDeleteRoute } from './delete';
import { entriesEmptyRoute } from './empty';
import { entriesExportRoute } from './export-page';
import { entriesFileRoute } from './file';
import { entriesGetRoute } from './get';
import { entriesListRoute } from './list';
import { entriesSourceGetRoute } from './source-get';
import { entriesUpdateRoute } from './update';

/** Entries routes keyed by route name. */
export function entriesRoutes(): Record<string, PluginRoute> {
  return {
    'entries/list': entriesListRoute,
    'entries/counts': entriesCountsRoute,
    'entries/get': entriesGetRoute,
    'entries/source-get': entriesSourceGetRoute,
    'entries/update': entriesUpdateRoute,
    'entries/delete': entriesDeleteRoute,
    'entries/empty': entriesEmptyRoute,
    'entries/export-page': entriesExportRoute,
    'entries/file': entriesFileRoute,
  } as Record<string, PluginRoute>;
}
