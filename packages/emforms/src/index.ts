/**
 * emforms Descriptor
 *
 * Runs in `astro.config.mjs` (Node, config time): `emdash({ plugins: [emforms({ ... })] })`.
 */

/**
 * EmDash / Astro Dependencies
 */
import type { PluginDescriptor } from 'emdash';

/**
 * Internal Dependencies
 */
import type { EmformsOptions } from './options';
import { ADMIN_PAGES, ADMIN_WIDGETS, PLUGIN_ID, PLUGIN_VERSION } from './plugin/meta';

export { emformsPages, FORM_PAGE_PATTERN } from './astro/integration';
export type { EmformsOptions, FilesOptions } from './options';

/** Returns the server entry: the Workers-only one when files go to R2 (D36). */
export function pickEntrypoint(options: EmformsOptions): 'emforms/plugin' | 'emforms/plugin-cf' {
  return options.files?.driver === 'r2' ? 'emforms/plugin-cf' : 'emforms/plugin';
}

/** Descriptor factory for the free emforms plugin. Options must be JSON. */
export function emforms(options: EmformsOptions = {}): PluginDescriptor<EmformsOptions> {
  return {
    id: PLUGIN_ID,
    version: PLUGIN_VERSION,
    format: 'native',
    entrypoint: pickEntrypoint(options),
    adminEntry: 'emforms/admin',
    componentsEntry: 'emforms/astro',
    adminPages: ADMIN_PAGES,
    adminWidgets: ADMIN_WIDGETS,
    options,
  };
}
